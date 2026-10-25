const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const compiled = ts.transpileModule(fs.readFileSync('src/components/PatientPinScreen.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText;

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

async function fixture(overrides = {}) {
  const timers = new Map();
  const focusEvents = [];
  const attempts = [];
  let nextTimer = 1, tree, nativeFocused = false, blurCalls = 0;
  const mod = { exports: {} };
  vm.runInNewContext(compiled, {
    module: mod, exports: mod.exports, Error,
    setTimeout(callback, delay) { const id = nextTimer++; timers.set(id, { callback, delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
    require(name) {
      if(name==='../theme/popup')return require('./helpers/popup-theme.cjs');
      if (name === 'react' || name.startsWith('react/')) return require(name);
      if (name === 'react-native') return {
        ActivityIndicator: 'Spinner', Image: 'Image', Pressable: 'Button', ScrollView: 'Scroll',
        Text: 'Text', TextInput: 'Input', View: 'View', StyleSheet: { create: styles => styles },
        useWindowDimensions: () => ({ width: 360, height: 800 }),
        BackHandler: { addEventListener: () => ({ remove() {} }) },
      };
      if (name === 'react-native-safe-area-context') return { SafeAreaView: 'SafeArea' };
      if (name === 'expo-status-bar') return { StatusBar: () => null };
      if (name === './PatientPrivacyBoundary') return { PatientModal: ({ visible, children }) => visible ? children : null };
      if (name === './PinRecoveryProgress') return { __esModule: true, default: () => null };
      if (name.endsWith('.png')) return 'test-logo';
      throw new Error(name);
    },
  });
  const Screen = mod.exports.default;
  let props = { mode: 'unlock', email: 'patient@example.test', onExit() {},
    onSubmit: async pin => { attempts.push(pin); }, ...overrides };
  await act(() => {
    tree = create(React.createElement(Screen, props), {
      createNodeMock(node) {
        if (node.type !== 'Input') return null;
        return {
          blur() { nativeFocused = false; blurCalls++; },
          focus() {
            const input = tree.root.findByType('Input');
            // RN ignores focus on disabled inputs and inputs still marked focused,
            // even when Android has already hidden their soft keyboard.
            const accepted = input.props.editable && !nativeFocused;
            focusEvents.push({ accepted, value: input.props.value });
            if (accepted) nativeFocused = true;
          },
        };
      },
    });
  });
  return {
    tree, timers, focusEvents, attempts,
    blurCalls: () => blurCalls,
    input: () => tree.root.findByType('Input'),
    async enter(value) { await act(async () => { this.input().props.onChangeText(value); }); },
    async flushFocus(maxDelay = Infinity) {
      await act(() => {
        for (const [id, timer] of [...timers]) {
          if (timer.delay > maxDelay) continue;
          timers.delete(id);
          timer.callback();
        }
      });
    },
    async update(changes) {
      props = { ...props, ...changes };
      await act(() => tree.update(React.createElement(Screen, props)));
    },
    async close() { await act(() => tree.unmount()); },
  };
}

test('wrong PIN automatically focuses the cleared, enabled field after commit, then accepts the next PIN without a tap', async () => {
  const check = deferred();
  let attempts = 0;
  const f = await fixture({ onSubmit: async pin => {
    attempts++;
    if (attempts === 1) await check.promise;
    else assert.equal(pin, '012345');
  } });
  try {
    await f.flushFocus();
    f.focusEvents.length = 0;
    await f.enter('111111');
    assert.equal(f.input().props.editable, false);
    await act(async () => { check.reject(new Error('Incorrect PIN. Please try again.')); });
    assert.equal(f.input().props.editable, true);
    assert.equal(f.input().props.value, '');
    assert.equal(f.focusEvents.length, 0, 'Do not focus before the reset commits');
    await f.flushFocus(0);
    assert.deepEqual(f.focusEvents, [{ accepted: true, value: '' }]);
    assert.equal(f.blurCalls(), 1, 'Reset stale Android focus so its keyboard opens without a tap');
    assert.match(JSON.stringify(f.tree.toJSON()), /Incorrect PIN/);
    await f.enter('01234');
    assert.equal(attempts, 1);
    assert.doesNotMatch(JSON.stringify(f.tree.toJSON()), /Incorrect PIN/);
    await f.enter('012345');
    assert.equal(attempts, 2, 'Typing all six digits retries automatically, with no box or button tap');
    await f.flushFocus();
    assert.equal(f.focusEvents.length, 1, 'A successful attempt does not request another retry focus');
  } finally { await f.close(); }
});

test('repeated immediate wrong-PIN responses refocus every time even when the error message is identical', async () => {
  const f = await fixture({ onSubmit: async () => { throw new Error('Incorrect PIN. Please try again.'); } });
  try {
    await f.flushFocus();
    f.focusEvents.length = 0;
    for (const pin of ['111111', '222222', '333333']) {
      await f.enter(pin);
      assert.equal(f.input().props.value, '');
      await f.flushFocus(0);
    }
    assert.deepEqual(f.focusEvents, Array.from({ length: 3 }, () => ({ accepted: true, value: '' })));
  } finally { await f.close(); }
});

test('verification keeps the input disabled and blocks duplicate requests without stealing focus', async () => {
  const check = deferred();
  let attempts = 0;
  const f = await fixture({ onSubmit: () => { attempts++; return check.promise; } });
  try {
    await f.enter('123456');
    assert.equal(f.input().props.editable, false);
    await f.flushFocus();
    assert.equal(f.focusEvents.length, 0, 'Initial focus timer is cancelled while checking');
    await f.enter('654321');
    assert.equal(attempts, 1);
    await act(async () => { check.resolve(); });
  } finally { await f.close(); }
});

test('leaving PIN login cancels a queued retry focus and late failures cannot reopen its keyboard', async () => {
  const f = await fixture({ onSubmit: async () => { throw new Error('Incorrect PIN'); } });
  await f.flushFocus();
  f.focusEvents.length = 0;
  await f.enter('111111');
  assert.ok(f.timers.size > 0);
  await f.close();
  assert.equal(f.timers.size, 0);
  await f.flushFocus();
  assert.equal(f.focusEvents.length, 0);

  const check = deferred();
  const late = await fixture({ onSubmit: () => check.promise });
  await late.enter('111111');
  await late.close();
  await act(async () => { check.reject(new Error('Incorrect PIN')); });
  assert.equal(late.timers.size, 0);
  assert.equal(late.focusEvents.length, 0);
});

test('success popup cancels retry focus and keeps PIN entry blocked', async () => {
  const f = await fixture({ onSubmit: async () => { throw new Error('Incorrect PIN'); } });
  try {
    await f.flushFocus();
    f.focusEvents.length = 0;
    await f.enter('111111');
    await f.update({ successMessage: 'Your PIN was successfully changed.', onSuccess() {} });
    assert.equal(f.input().props.editable, false);
    await f.flushFocus();
    assert.equal(f.focusEvents.length, 0);
  } finally { await f.close(); }
});

test('PIN creation retains its own keypad and does not request the native keyboard', async () => {
  const f = await fixture({ mode: 'create' });
  try {
    await f.flushFocus();
    assert.equal(f.tree.root.findAllByType('Input').length, 0);
    assert.equal(f.focusEvents.length, 0);
    assert.equal(f.timers.size, 0);
  } finally { await f.close(); }
});
