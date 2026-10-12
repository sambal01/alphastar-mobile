type SupportChatLayoutInput = {
  viewportWidth: number;
  viewportHeight: number;
  initialViewportHeight: number;
  safeTop: number;
  safeBottom: number;
  bottomNavHeight: number;
  keyboardHeight: number;
  keyboardVisible: boolean;
};

// The modal may resize for Android's keyboard, or the keyboard may overlay
// it. Reserve only the remaining overlap, never the keyboard height twice.
export function supportChatLayout(input: SupportChatLayoutInput) {
  const viewportWidth = Math.max(0, input.viewportWidth);
  const viewportHeight = Math.max(0, input.viewportHeight);
  const initialHeight = Math.max(viewportHeight, input.initialViewportHeight);
  const sideInset = Math.min(24, Math.max(12, Math.round(viewportWidth * 0.04)));
  const width = Math.max(0, Math.min(480, viewportWidth - sideInset * 2));
  const keyboardOpen = input.keyboardVisible && input.keyboardHeight > 0;
  const resizedBy = Math.max(0, initialHeight - viewportHeight);
  const keyboardOverlap = keyboardOpen ? Math.max(0, input.keyboardHeight - resizedBy) : 0;
  const bottom = keyboardOpen
    ? keyboardOverlap + Math.max(12, input.safeBottom)
    : Math.max(0, input.bottomNavHeight) + 12;
  const availableHeight = Math.max(0, viewportHeight - bottom - Math.max(0, input.safeTop) - 12);
  const preferredHeight = Math.min(680, Math.round(initialHeight * 0.72));
  return {
    width,
    right: Math.round((viewportWidth - width) / 2),
    bottom,
    height: Math.min(preferredHeight, availableHeight),
  };
}
