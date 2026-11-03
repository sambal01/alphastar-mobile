const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const filename = path.join(__dirname, '../src/lib/useKeyboardFormScroll.ts');
const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function runtime() {
  const slots = [], effects = [], timers = new Map(), listeners = new Map();
  const measurements = [], scrolls = [];
  let cursor = 0, now = 0, timerId = 0;
  let nativeFocusedInput = null;
  let nativeKeyboardMetrics;
  const sameDependencies = (left, right) => left?.length === right.length
    && right.every((value, index) => Object.is(value, left[index]));
  const react = {
    useRef(initial) {
      const index = cursor++;
      return slots[index] ||= { current: initial };
    },
    useState(initial) {
      const index = cursor++;
      slots[index] ||= { value: initial };
      return [slots[index].value, value => {
        slots[index].value = typeof value === 'function' ? value(slots[index].value) : value;
      }];
    },
    useCallback(callback, dependencies) {
      const index = cursor++;
      if (!sameDependencies(slots[index]?.dependencies, dependencies)) {
        slots[index] = { dependencies, callback };
      }
      return slots[index].callback;
    },
    useEffect(callback, dependencies) {
      const index = cursor++;
      if (sameDependencies(slots[index]?.dependencies, dependencies)) return;
      effects.push(() => {
        slots[index]?.cleanup?.();
        slots[index] = { dependencies, cleanup: callback() };
      });
    },
  };
  const module = { exports: {} };
  vm.runInNewContext(compiled, {
    exports: module.exports, module,
    require(name) {
      if (name === 'react') return react;
      assert.equal(name, 'react-native');
      return { TextInput: { State: { currentlyFocusedInput: () => nativeFocusedInput } }, Keyboard: { metrics: () => nativeKeyboardMetrics, addListener(name, callback) {
        const callbacks = listeners.get(name) || new Set();
        callbacks.add(callback);
        listeners.set(name, callbacks);
        return { remove: () => callbacks.delete(callback) };
      } } };
    },
    setTimeout(callback, delay) {
      const id = ++timerId;
      timers.set(id, { callback, due: now + delay });
      return id;
    },
    clearTimeout: id => timers.delete(id),
  }, { filename });

  const r = {
    library: module.exports, timers, listeners, measurements, scrolls,
    render(resetKey = 'form:1') {
      cursor = 0;
      r.hook = module.exports.useKeyboardFormScroll(resetKey);
      effects.splice(0).forEach(run => run());
      return r.hook;
    },
    unmount() { slots.forEach(slot => slot?.cleanup?.()); },
    advance(milliseconds = 60) {
      const end = now + milliseconds;
      for (;;) {
        const next = [...timers].filter(([, timer]) => timer.due <= end)
          .sort((left, right) => left[1].due - right[1].due)[0];
        if (!next) break;
        now = next[1].due;
        timers.delete(next[0]);
        next[1].callback();
      }
      now = end;
    },
    keyboard(name, screenY = 500) {
      listeners.get(name)?.forEach(callback => callback({ endCoordinates: { screenY } }));
    },
    nativeFocus(input) { nativeFocusedInput = input; r.hook.onFocus(); },
    keyboardMetrics(metrics) { nativeKeyboardMetrics = metrics; },
    field(top = 450, height = 64) {
      return {
        top, height, focused: true,
        isFocused() { return this.focused; },
        measureInWindow(callback) { measurements.push(() => callback(0, this.top, 150, this.height)); },
      };
    },
    measureNext() {
      assert.ok(measurements.length, 'Expected a native measurement');
      measurements.shift()();
    },
    measureAll() { while (measurements.length) r.measureNext(); },
    setOffset(y) { r.hook.onScroll({ nativeEvent: { contentOffset: { y } } }); },
  };
  r.scroll = {
    top: 100, height: 400,
    getNativeScrollRef() { return this; },
    measureInWindow(callback) { measurements.push(() => callback(0, this.top, 360, this.height)); },
    scrollTo(options) { scrolls.push({ ...options }); },
  };
  r.render().scrollRef.current = r.scroll;
  return r;
}

test('geometry preserves visible fields and clears either the keyboard or resized viewport', () => {
  const { keyboardScrollTarget: target } = runtime().library;
  const base = { scrollY: 200, viewportTop: 100, viewportHeight: 400, inputTop: 240, inputHeight: 64 };
  assert.equal(target(base), 200, 'A visible field must not jump');
  assert.equal(target({ ...base, inputTop: 450 }), 238, 'The field bottom clears the viewport by 24px');
  assert.equal(target({ ...base, viewportHeight: 700, inputTop: 450, keyboardTop: 500 }), 238,
    'An overlay keyboard limits the visible bottom');
  assert.equal(target({ ...base, viewportHeight: 350, inputTop: 430, keyboardTop: 500 }), 268,
    'A resized Android viewport can end above the keyboard screen coordinate');
});

test('keyboard space covers only overlap, not an already resized viewport', () => {
  const { keyboardOverlapInset: inset } = runtime().library;
  assert.equal(inset(100, 700, 500), 300);
  assert.equal(inset(100, 400, 500), 0);
  assert.equal(inset(100, 350, 500), 0);
  assert.equal(inset(100, 700), 0);
  assert.equal(inset(100, 0, 500), 0);
  assert.equal(inset(100, 400, 50), 400);
});

test('focusing a form while the keyboard is already open reads native metrics', () => {
  const r = runtime(), field = r.field(650);
  r.scroll.height = 700;
  r.keyboardMetrics({ screenY: 500, height: 300 });
  r.nativeFocus(field); // No new show event when switching to this form.
  r.advance(); r.measureAll(); r.render();
  assert.equal(r.hook.bottomInset, 300);
  assert.deepEqual(r.scrolls[0], { y: 238, animated: true });
});

test('the last field can clear an overlay keyboard after extra space commits', () => {
  const r = runtime(), field = r.field(700);
  r.scroll.height = 700;
  const contentHeight = 900;
  let appliedY = 0;
  r.scroll.scrollTo = ({ y }) => {
    // Model native ScrollView clamping, which the old tests did not simulate.
    appliedY = Math.min(y, contentHeight + r.hook.bottomInset - r.scroll.height);
    r.setOffset(appliedY);
    field.top = 800 - appliedY;
  };
  r.setOffset(100);
  r.hook.focusInput(field);
  r.keyboard('keyboardDidShow', 500);
  r.advance(); r.measureAll();
  assert.equal(appliedY, 200, 'The initial scroll hits the old content end');
  assert.ok(field.top + field.height > 500, 'The field is still covered at that limit');
  r.render(); // Commit the inset and run its layout retry.
  assert.equal(r.hook.bottomInset, 300);
  r.advance(); r.measureAll();
  assert.equal(appliedY, 388);
  assert.equal(field.top + field.height, 476, 'The whole field clears the keyboard by 24px');
});

test('native resizing removes overlay space, and hiding clears it even without focus', () => {
  const r = runtime(), field = r.field(600);
  r.scroll.height = 700;
  r.hook.focusInput(field);
  r.keyboard('keyboardDidShow', 500);
  r.advance(); r.measureAll(); r.render();
  assert.equal(r.hook.bottomInset, 300);
  r.scroll.height = 400;
  r.hook.keepFocusedVisible();
  r.advance(); r.measureAll(); r.render();
  assert.equal(r.hook.bottomInset, 0, 'No double padding after Android resizes');
  r.scroll.height = 700;
  r.hook.keepFocusedVisible();
  r.advance(); r.measureAll(); r.render();
  assert.equal(r.hook.bottomInset, 300);
  r.hook.blurInput(field);
  r.keyboard('keyboardDidHide');
  r.render();
  assert.equal(r.hook.bottomInset, 0);
});

test('all three affected forms apply the inset and SMPE rechecks content layout', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/App.tsx'), 'utf8');
  assert.match(source, /paddingBottom: sy\(80\) \+ authKeyboard\.bottomInset/);
  assert.match(source, /contentBottomPadding\) \+ mainKeyboard\.bottomInset/);
  assert.match(source, /paddingBottom: 32 \+ recordKeyboard\.bottomInset/);
  assert.match(source, /onContentSizeChange=\{recordKeyboard\.keepFocusedVisible\}/);
  assert.match(source, /paddingBottom: styles\.profileDetailsModalContent\.paddingBottom \+ profileDetailsKeyboard\.bottomInset/);
});

test('geometry reveals fields above the viewport and handles oversized or unusable bounds', () => {
  const { keyboardScrollTarget: target } = runtime().library;
  const base = { scrollY: 200, viewportTop: 100, viewportHeight: 400, inputTop: 80, inputHeight: 64 };
  assert.equal(target(base), 164, 'Reveal the top with 16px clearance');
  assert.equal(target({ ...base, scrollY: 10 }), 0, 'Do not request negative scrolling');
  assert.equal(target({ ...base, inputTop: 200, inputHeight: 450 }), 284,
    'An oversized multiline field aligns its top');
  assert.equal(target({ ...base, inputTop: 116, inputHeight: 450 }), 200,
    'An already aligned oversized field stays still');
  assert.equal(target({ ...base, keyboardTop: 120 }), 200, 'No usable viewport means no scrolling');
});

test('focus waits for layout, coalesces repeated requests, and uses the current scroll offset', () => {
  const r = runtime(), field = r.field();
  r.hook.focusInput(field);
  r.advance(40);
  r.hook.keepFocusedVisible();
  assert.equal(r.timers.size, 1);
  r.advance(59);
  assert.equal(r.measurements.length, 0);
  r.setOffset(200);
  r.advance(1);
  r.measureAll();
  assert.deepEqual(r.scrolls, [{ y: 238, animated: true }]);
});

test('a bubbled password-field focus scrolls above the keyboard, including a field switch while it stays open', () => {
  const r = runtime(), password = r.field(580), confirmPassword = r.field(660);
  r.scroll.height = 700;
  r.nativeFocus(password);
  r.keyboard('keyboardDidShow', 500);
  r.advance(); r.measureAll();
  assert.deepEqual(r.scrolls, [{ y: 168, animated: true }]);
  password.focused = false;
  r.nativeFocus(confirmPassword);
  r.hook.onBlur(); // A late blur from the previous field must not cancel this focus.
  r.advance(); r.measureAll();
  assert.deepEqual(r.scrolls.at(-1), { y: 248, animated: true });
  confirmPassword.focused = false;
  r.hook.onBlur();
  r.keyboard('keyboardDidChangeFrame', 450);
  r.advance();
  assert.equal(r.measurements.length, 0);
});

test('keyboard show and frame events remeasure the focused input after native resize', () => {
  const r = runtime(), field = r.field(450);
  r.scroll.height = 700;
  r.setOffset(100);
  r.hook.focusInput(field);
  r.advance();
  r.measureAll();
  assert.equal(r.scrolls.length, 0, 'Initially visible without the keyboard');
  r.keyboard('keyboardDidShow', 500);
  r.advance();
  r.measureAll();
  assert.deepEqual(r.scrolls, [{ y: 138, animated: true }]);
  r.scroll.height = 350;
  r.keyboard('keyboardDidChangeFrame', 450);
  r.advance();
  r.measureAll();
  assert.deepEqual(r.scrolls.at(-1), { y: 188, animated: true });
});

test('layout or multiline growth rechecks the same input without another keyboard event', () => {
  const r = runtime(), field = r.field(300, 64);
  r.hook.focusInput(field);
  r.advance();
  r.measureAll();
  assert.equal(r.scrolls.length, 0);
  field.height = 200;
  r.hook.keepFocusedVisible();
  r.advance();
  r.measureAll();
  assert.deepEqual(r.scrolls, [{ y: 24, animated: true }]);
});

test('an already resized viewport does not reserve the keyboard height a second time', () => {
  const r = runtime(), field = r.field(290, 64);
  r.scroll.height = 300;
  r.setOffset(200);
  r.hook.focusInput(field);
  r.keyboard('keyboardDidShow', 400);
  r.advance();
  r.measureAll();
  assert.equal(r.scrolls.length, 0, 'The field is fully visible above the resized bottom at 400');
});

test('switching focus rejects late input measurements and ignores the old field blur', () => {
  const r = runtime(), previous = r.field(470), next = r.field(420);
  r.hook.focusInput(previous);
  r.advance();
  r.measureNext(); // Leave the old input's measurement in flight.
  r.hook.focusInput(next);
  r.hook.blurInput(previous);
  r.measureNext();
  assert.equal(r.scrolls.length, 0, 'The previous input cannot move the form');
  assert.equal(r.timers.size, 1, 'Its delayed blur cannot cancel the new input');
  r.advance();
  r.measureAll();
  assert.deepEqual(r.scrolls, [{ y: 8, animated: true }]);
});

test('a newer layout request invalidates an in-flight viewport measurement', () => {
  const r = runtime(), field = r.field();
  r.hook.focusInput(field);
  r.advance();
  r.hook.keepFocusedVisible();
  r.measureNext();
  assert.equal(r.measurements.length, 0, 'Stale viewport results must not measure the input');
  r.advance();
  r.measureAll();
  assert.deepEqual(r.scrolls, [{ y: 38, animated: true }]);
});

test('blur cancels queued work and native focus loss rejects in-flight work', () => {
  const r = runtime(), field = r.field();
  r.hook.focusInput(field);
  r.hook.blurInput(field);
  r.advance();
  assert.equal(r.measurements.length, 0);
  r.hook.focusInput(field);
  r.advance();
  r.measureNext();
  field.focused = false;
  r.measureNext();
  assert.equal(r.scrolls.length, 0);
});

test('keyboard hide cancels old work and discards the old keyboard boundary', () => {
  const r = runtime(), field = r.field();
  r.scroll.height = 700;
  r.hook.focusInput(field);
  r.keyboard('keyboardDidShow', 500);
  r.advance();
  r.measureNext();
  r.keyboard('keyboardWillHide');
  r.measureNext();
  assert.equal(r.scrolls.length, 0);
  r.keyboard('keyboardDidHide');
  r.hook.keepFocusedVisible();
  r.advance();
  r.measureAll();
  assert.equal(r.scrolls.length, 0, 'Hidden keyboards no longer obscure the field');
});

test('changing form step clears focused work but preserves stable hook listeners', () => {
  const r = runtime(), field = r.field();
  r.hook.focusInput(field);
  r.advance();
  r.measureNext();
  r.render('form:2');
  r.measureNext();
  r.keyboard('keyboardDidShow');
  r.advance();
  assert.equal(r.measurements.length, 0, 'The previous step input is no longer measured');
  assert.equal(r.scrolls.length, 0);
  assert.equal([...r.listeners.values()].reduce((sum, callbacks) => sum + callbacks.size, 0), 4);
});

test('unmount removes keyboard subscriptions and invalidates queued native work', () => {
  const r = runtime(), field = r.field();
  r.hook.focusInput(field);
  r.advance();
  r.measureNext();
  r.unmount();
  r.measureNext();
  r.keyboard('keyboardDidShow');
  assert.equal(r.timers.size, 0);
  assert.equal(r.scrolls.length, 0);
  assert.ok([...r.listeners.values()].every(callbacks => callbacks.size === 0));
});

test('explicit section reset clears the old offset, keyboard inset and in-flight focus measurements', () => {
  const r = runtime(), previous = r.field(650);
  r.scroll.height = 700;
  r.setOffset(240);
  r.hook.focusInput(previous);
  r.keyboard('keyboardDidShow', 500);
  r.advance(); r.measureAll(); r.render();
  assert.equal(r.hook.bottomInset, 300);
  r.scrolls.length = 0;
  r.hook.focusInput(previous);
  r.advance(); r.measureNext();
  r.hook.resetToTop();
  r.measureAll(); r.advance(); r.render();
  assert.equal(r.hook.bottomInset, 0);
  assert.deepEqual(r.scrolls, [{ x: 0, y: 0, animated: false }], 'Late results cannot scroll the new section away from its heading');
  r.scroll.height = 400;
  r.hook.focusInput(r.field(450));
  r.advance(); r.measureAll();
  assert.deepEqual(r.scrolls.at(-1), { y: 38, animated: true }, 'The new input uses offset zero rather than the previous section offset');
  r.unmount();
});
