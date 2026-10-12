const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const compile = text => ts.transpileModule(text, { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
const helper = compile(fs.readFileSync('src/lib/helpPromptCycle.ts', 'utf8'));
const appSource = fs.readFileSync('src/App.tsx', 'utf8');
const ast = ts.createSourceFile('App.tsx', appSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function find(predicate, node = ast) { if (predicate(node)) return node; return ts.forEachChild(node, child => find(predicate, child)); }
function fixture() {
  let now = 0, id = 0;
  const timers = new Map(), callbacks = [];
  const context = {
    exports: {}, setTimeout(callback, delay) { const key = ++id; timers.set(key, { callback, at: now + delay }); callbacks.push(callback); return key; },
    clearTimeout(key) { timers.delete(key); },
  };
  vm.runInNewContext(helper, context);
  function advance(elapsed) {
    const until = now + elapsed;
    for (let count = 0; ; count++) {
      assert.ok(count < 100, 'Bounded prompt timer loop');
      const next = [...timers].filter(([, timer]) => timer.at <= until).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      timers.delete(next[0]); now = next[1].at; next[1].callback();
    }
    now = until;
  }
  return { create: context.exports.createHelpPromptCycle, timers, callbacks, advance, now: () => now };
}
function cycleFixture() {
  const f = fixture(), events = [];
  const cycle = f.create({ firstDelay: 10000, visibleDuration: 5000, repeatDelay: 60000,
    onShow: () => events.push(['show', f.now()]), onHide: immediate => events.push(['hide', f.now(), immediate]),
  });
  return { ...f, cycle, events };
}

test('help prompt waits ten seconds, shows five seconds, and repeats every minute with one timer', () => {
  const f = cycleFixture(); f.cycle.setActive(true);
  assert.equal(f.timers.size, 1);
  f.advance(9999); assert.equal(f.events.some(event => event[0] === 'show'), false);
  f.advance(1); assert.deepEqual(f.events.at(-1), ['show', 10000]);
  f.advance(4999); assert.equal(f.events.at(-1)[0], 'show');
  f.advance(1); assert.deepEqual(f.events.at(-1), ['hide', 15000, false]);
  f.advance(54999); assert.equal(f.events.at(-1)[0], 'hide');
  f.advance(1); assert.deepEqual(f.events.at(-1), ['show', 70000]);
  f.advance(60000); assert.deepEqual(f.events.at(-1), ['show', 130000]);
  assert.equal(f.timers.size, 1); f.cycle.dispose(); assert.equal(f.timers.size, 0);
});

test('minimizing during visible prompt immediately resets it and resume starts a fresh non-stuck cycle', () => {
  const f = cycleFixture(); f.cycle.setActive(true); f.advance(11000);
  const staleDismiss = f.callbacks.at(-1);
  f.cycle.setActive(false);
  assert.deepEqual(f.events.at(-1), ['hide', 11000, true]); assert.equal(f.timers.size, 0);
  f.advance(600000); staleDismiss();
  assert.equal(f.events.at(-1)[0], 'hide'); assert.equal(f.timers.size, 0, 'No background callback restarts a cycle');
  f.cycle.setActive(true); const startedAt = f.now();
  f.advance(10000); assert.deepEqual(f.events.at(-1), ['show', startedAt + 10000]);
  f.advance(5000); assert.deepEqual(f.events.at(-1), ['hide', startedAt + 15000, false]);
  f.advance(55000); assert.deepEqual(f.events.at(-1), ['show', startedAt + 70000]);
  f.cycle.dispose();
});

test('rapid background/foreground changes, repeated active events, and stale callbacks cannot duplicate prompt timers', () => {
  const f = cycleFixture(); f.cycle.setActive(true); const staleShow = f.callbacks.at(-1);
  f.advance(2000); f.cycle.setActive(false); f.cycle.setActive(true); f.cycle.setActive(true);
  staleShow(); assert.equal(f.events.some(event => event[0] === 'show'), false);
  assert.equal(f.timers.size, 1);
  f.advance(9999); assert.equal(f.events.some(event => event[0] === 'show'), false);
  f.advance(1); assert.equal(f.events.filter(event => event[0] === 'show').length, 1);
  const lateCallback = f.callbacks.at(-1); f.cycle.dispose(); lateCallback(); f.cycle.setActive(true);
  assert.equal(f.timers.size, 0); assert.equal(f.events.at(-1)[0], 'show');
});

test('actual app effect clears prompt animation on background and resumes only while Home is eligible', () => {
  const f = fixture(), listeners = new Set(); let visible = false, mounted = true, opacity = 1, stops = 0;
  const context = { ...f, createHelpPromptCycle: f.create, tawkPromptFirstDelayMs: 10000, tawkPromptRepeatMs: 60000, tawkPromptVisibleMs: 5000,
    tawkPromptEligibleRef: { current: true }, AppState: { currentState: 'active', addEventListener(event, callback) { assert.equal(event, 'change'); listeners.add(callback); return { remove() { listeners.delete(callback); } }; } },
    setTawkPromptVisible: value => { visible = value; }, setTawkPromptMounted: value => { mounted = value; },
    tawkPromptProgress: { stopAnimation() { stops++; }, setValue(value) { opacity = value; } },
  };
  const effect = find(node => ts.isCallExpression(node) && node.expression.getText(ast) === 'useEffect' && node.arguments[0].getText(ast).includes('const cycle = createHelpPromptCycle'));
  assert.ok(effect);
  const cleanup = vm.runInNewContext(compile(`(${effect.arguments[0].getText(ast)})();`), context);
  assert.equal(listeners.size, 1); assert.equal(mounted, false); assert.equal(opacity, 0);
  f.advance(10000); assert.equal(visible, true);
  const change = state => { context.AppState.currentState = state; for (const callback of listeners) callback(state); };
  change('background'); assert.equal(visible, false); assert.equal(mounted, false); assert.equal(opacity, 0); assert.ok(stops > 0);
  f.advance(20000); assert.equal(f.timers.size, 0);
  context.tawkPromptEligibleRef.current = false; change('active'); assert.equal(f.timers.size, 0);
  context.tawkPromptEligibleRef.current = true; change('active'); assert.equal(f.timers.size, 1);
  f.advance(10000); assert.equal(visible, true);
  cleanup(); assert.equal(f.timers.size, 0); assert.equal(listeners.size, 0);
});

test('interrupted prompt exit animation cannot unmount the new prompt after reopening', () => {
  let mounted = true, finish, stopped = 0;
  const context = { tawkPromptVisible: false, tawkPromptEligibleRef: { current: true }, AppState: { currentState: 'active' },
    tawkPromptProgress: { stopAnimation() { stopped++; }, setValue() {} }, setTawkPromptMounted: value => { mounted = value; },
    Animated: { timing: () => ({ start: callback => { finish = callback; } }) }, Easing: { in: value => value, out: value => value, cubic: 'cubic' },
  };
  const effect = find(node => ts.isCallExpression(node) && node.expression.getText(ast) === 'useEffect' && node.arguments[0].getText(ast).includes('let current = true') && node.arguments[0].getText(ast).includes('tawkPromptProgress'));
  const cleanup = vm.runInNewContext(compile(`(${effect.arguments[0].getText(ast)})();`), context);
  assert.equal(typeof finish, 'function'); cleanup(); mounted = true; finish({ finished: true });
  assert.equal(mounted, true); assert.ok(stopped >= 2);
});

test('opening Agent Support clears the prompt and hides the native green chat launcher', () => {
  const events = [], context = { screen: 'dashboard', previousScreenRef: { current: 'profile' },
    setTawkPromptVisible: value => events.push(['visible', value]), setTawkPromptMounted: value => events.push(['mounted', value]),
    tawkPromptProgress: { stopAnimation() {}, setValue: value => events.push(['opacity', value]) },
    setHumanSupportSummary: value => events.push(['summary', value]), setTawkBubbleOpen: value => events.push(['bot', value]),
    setHumanSupportBubbleOpen: value => events.push(['support', value]),
  };
  const open = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'openHumanSupport');
  vm.runInNewContext(compile(`${open.getText(ast)}; openHumanSupport('Synthetic summary');`), context);
  assert.ok(events.some(event => event[0] === 'visible' && event[1] === false));
  assert.ok(events.some(event => event[0] === 'mounted' && event[1] === false));
  assert.ok(events.some(event => event[0] === 'support' && event[1] === true));
  const condition = find(node => ts.isJsxExpression(node) && node.getText(ast).includes('styles.tawkNavDock') && node.getText(ast).includes('screen === "dashboard"'));
  const shown = vm.runInNewContext(compile(`(${condition.expression.getText(ast)})`), { React, exports: {}, screen: 'dashboard', tawkBubbleOpen: false, humanSupportBubbleOpen: true });
  assert.equal(shown, false, 'Launcher never renders under Agent Support');
});

test('human support WebView stays visually hidden until signed chat is ready, avoiding its green startup launcher flash', () => {
  const webview = find(node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === 'WebView' && node.getText(ast).includes('html: tawkHtml'));
  assert.ok(webview);
  const style = webview.attributes.properties.find(attribute => attribute.name?.text === 'style').initializer.expression;
  for (const isLoading of [true, false]) {
    const evaluated = vm.runInNewContext(compile(`(${style.getText(ast)})`), { isLoading, styles: { tawkWebView: { flex: 1 } } });
    const combined = Object.assign({}, ...evaluated.filter(Boolean));
    assert.equal(combined.opacity, isLoading ? 0 : undefined);
    assert.equal(combined.flex, 1, 'Loading concealment does not interfere with widget layout or secure authentication');
  }
  assert.match(appSource, /event\.nativeEvent\.data === "tawk-ready"[\s\S]*?setIsLoading\(false\)/);
});
