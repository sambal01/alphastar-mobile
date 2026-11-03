import { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, TextInput, type KeyboardEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView } from "react-native";

/** Move only obscured fields, preserving the patient's scroll position otherwise. */
export function keyboardScrollTarget({ scrollY, viewportTop, viewportHeight, inputTop, inputHeight, keyboardTop }: {
  scrollY: number;
  viewportTop: number;
  viewportHeight: number;
  inputTop: number;
  inputHeight: number;
  keyboardTop?: number;
}) {
  const top = viewportTop + 16;
  const bottom = Math.min(viewportTop + viewportHeight, keyboardTop ?? Infinity) - 24;
  if (bottom <= top) return scrollY;
  // Oversized multiline boxes align at their top; their own native scrolling
  // keeps the caret visible. Ordinary boxes remain visible in full.
  const delta = inputHeight > bottom - top || inputTop < top
    ? inputTop - top
    : Math.max(0, inputTop + inputHeight - bottom);
  return Math.max(0, scrollY + delta);
}

/** Reserve only the keyboard area still overlapping this particular viewport. */
export function keyboardOverlapInset(viewportTop: number, viewportHeight: number, keyboardTop?: number) {
  if (keyboardTop === undefined || !Number.isFinite(keyboardTop) || viewportHeight <= 0) return 0;
  return Math.max(0, Math.min(viewportHeight, viewportTop + viewportHeight - keyboardTop));
}

export function useKeyboardFormScroll(resetKey: string) {
  const scrollRef = useRef<ScrollView | null>(null);
  const focusedInput = useRef<TextInput | null>(null);
  const scrollY = useRef(0);
  const keyboardTop = useRef<number | undefined>(undefined);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  const generation = useRef(0);
  const [bottomInset, setBottomInset] = useState(0);

  const cancelPending = useCallback(() => {
    generation.current += 1;
    if (pending.current !== null) clearTimeout(pending.current);
    pending.current = null;
  }, []);

  const resetToTop = useCallback(() => {
    focusedInput.current = null;
    cancelPending();
    scrollY.current = 0;
    keyboardTop.current = undefined;
    setBottomInset(0);
    scrollRef.current?.scrollTo({ x: 0, y: 0, animated: false });
  }, [cancelPending]);

  const keepFocusedVisible = useCallback(() => {
    cancelPending();
    const request = generation.current;
    // Wait for the resized ScrollView and the hidden form buttons to lay out.
    pending.current = setTimeout(() => {
      pending.current = null;
      const input = focusedInput.current;
      const scroll = scrollRef.current;
      if (!input || !scroll) return;
      const isCurrent = () => generation.current === request && focusedInput.current === input && input.isFocused();
      scroll.getNativeScrollRef()?.measureInWindow((_x, viewportTop, _width, viewportHeight) => {
        if (!isCurrent() || viewportHeight <= 0) return;
        // adjustResize is not enough when an edge-to-edge window is overlaid.
        // Adding only the measured overlap also avoids double keyboard padding
        // when Android (or KeyboardAvoidingView on iOS) already resized us.
        setBottomInset(keyboardOverlapInset(viewportTop, viewportHeight, keyboardTop.current));
        input.measureInWindow((_inputX, inputTop, _inputWidth, inputHeight) => {
          if (!isCurrent() || inputHeight <= 0) return;
          const nextY = keyboardScrollTarget({
            scrollY: scrollY.current, viewportTop, viewportHeight,
            inputTop, inputHeight, keyboardTop: keyboardTop.current,
          });
          if (Math.abs(nextY - scrollY.current) > 1) scroll.scrollTo({ y: nextY, animated: true });
        });
      });
    }, 60);
  }, [cancelPending]);

  const focusInput = useCallback((input: TextInput | null) => {
    // A form may mount or receive focus while the keyboard is already open.
    const metrics = Keyboard.metrics?.();
    if (metrics) keyboardTop.current = metrics.screenY;
    focusedInput.current = input;
    keepFocusedVisible();
  }, [keepFocusedVisible]);

  const blurInput = useCallback((input: TextInput | null) => {
    // A late blur from the previous field must not cancel a newly focused one.
    if (focusedInput.current !== input) return;
    focusedInput.current = null;
    cancelPending();
  }, [cancelPending]);

  // TextInput focus events bubble through the containing ScrollView. This also
  // handles wrapped password inputs, OTP boxes, and switching fields while the
  // keyboard is already open, without wiring every individual input by hand.
  const onFocus = useCallback(() => {
    focusInput(TextInput.State.currentlyFocusedInput() as TextInput | null);
  }, [focusInput]);
  const onBlur = useCallback(() => {
    const input = focusedInput.current;
    if (input && !input.isFocused()) blurInput(input);
  }, [blurInput]);

  useEffect(() => {
    const show = (event: KeyboardEvent) => {
      keyboardTop.current = event.endCoordinates.screenY;
      keepFocusedVisible();
    };
    const hide = () => {
      keyboardTop.current = undefined;
      setBottomInset(0);
      cancelPending();
    };
    const subscriptions = [
      Keyboard.addListener("keyboardDidShow", show),
      Keyboard.addListener("keyboardDidChangeFrame", show),
      Keyboard.addListener("keyboardWillHide", hide),
      Keyboard.addListener("keyboardDidHide", hide),
    ];
    return () => {
      subscriptions.forEach(subscription => subscription.remove());
      cancelPending();
      focusedInput.current = null;
    };
  }, [cancelPending, keepFocusedVisible]);

  useEffect(() => {
    focusedInput.current = null;
    setBottomInset(0);
    cancelPending();
  }, [resetKey, cancelPending]);

  // The first scroll can be clamped at the old content end. Retry only after
  // React has committed the extra space, so the last field can move far enough.
  useEffect(() => {
    keepFocusedVisible();
  }, [bottomInset, keepFocusedVisible]);

  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollY.current = event.nativeEvent.contentOffset.y;
  }, []);

  return { scrollRef, bottomInset, focusInput, blurInput, keepFocusedVisible, onScroll, onFocus, onBlur, resetToTop };
}
