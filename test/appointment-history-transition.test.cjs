const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const compile = source => ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText;
function theme(file) {
  const exports = {};
  vm.runInNewContext(compile(fs.readFileSync(file, 'utf8')), { exports });
  return exports;
}
const { typography } = theme('src/theme/typography.ts');
const layout = theme('src/theme/layout.ts');
const compiled = compile(fs.readFileSync('src/components/ScheduleHistory.tsx', 'utf8'));
const session = { uid: 'patient-a' };
const complete = { id: 'complete', status: 'completed', serviceName: 'Completed consultation' };
const upcoming = { id: 'upcoming', status: 'scheduled', serviceName: 'Upcoming consultation' };

async function fixture(overrides = {}) {
  const timers = new Map(), calls = [], writes = [];
  let now = 0, timerId = 0, tree;
  const mod = { exports: {} };
  vm.runInNewContext(compiled, {
    module: mod, exports: mod.exports,
    setTimeout(callback, delay) { const id = ++timerId; timers.set(id, { callback, at: now + delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
    require(name) {
      if (name === 'react' || name.startsWith('react/')) return require(name);
      if (name === 'react-native') return {
        ActivityIndicator: 'Spinner', Image: 'Image', Pressable: 'Button', Text: 'Text', TextInput: 'Input', View: 'View',
        StyleSheet: { create: value => value }, Keyboard: { dismiss() { calls.push(['keyboard']); } },
      };
      if (name === 'lucide-react-native') return { History: 'HistoryIcon', Search: 'SearchIcon' };
      if (name === '../theme/typography') return { typography };
      if (name === '../theme/layout') return layout;
      if (name === '../lib/cache') return {
        async readCache() { return []; },
        async writeCache(key, events) { writes.push([key, Array.from(events)]); },
      };
      if (name.endsWith('.png')) return name;
      throw new Error(name);
    },
  });
  let props = {
    session, appointments: [complete, upcoming], queue: [], busy: false, historyOpen: false,
    onHistoryOpenChange(open) {
      calls.push(['history', open]);
      props = { ...props, historyOpen: open };
      tree.update(element());
    },
    onCancel() {}, onReschedule() {}, onBookAppointment() {}, ...overrides,
  };
  const element = () => React.createElement(mod.exports.default, props);
  await act(async () => { tree = create(element()); });
  return {
    tree, calls, writes, timers,
    text: () => JSON.stringify(tree.toJSON()),
    historyButton: () => tree.root.findAllByType('Button').find(node => node.props.accessibilityLabel?.startsWith('Appointment history')),
    async tapHistory() { const button = this.historyButton(); await act(() => button.props.onPress()); },
    async update(changes) { props = { ...props, ...changes }; await act(async () => { tree.update(element()); }); },
    async advance(ms) {
      now += ms;
      await act(async () => {
        for (const [id, timer] of timers) if (timer.at <= now) { timers.delete(id); timer.callback(); }
      });
    },
    async close() { await act(() => tree.unmount()); },
  };
}

test('appointment schedule and history omit staff comments while retaining schedule and current status', async () => {
  const appointments = [
    { ...upcoming, status: 'on_the_way', scheduledAt: '2026-10-30T01:00:00Z', staffUpdate: 'Private saved staff comment.' },
    { ...complete, staffUpdate: 'Older saved staff comment.' },
  ];
  const f = await fixture({ appointments });
  assert.doesNotMatch(f.text(), /Private saved staff comment|Staff update:/);
  assert.match(f.text(), /Upcoming consultation|Our staff is on the way/);
  await f.tapHistory(); assert.match(f.text(), /Completed consultation/);
  assert.doesNotMatch(f.text(), /Older saved staff comment|Staff update:/);
  assert.equal(appointments[0].staffUpdate, 'Private saved staff comment.', 'Saved data is preserved');
  await f.close();
});

test('history icon opens history immediately without a loading screen or timer', async () => {
  const f = await fixture();
  assert.match(f.text(), /Upcoming consultation/);
  assert.equal(f.tree.root.findAllByType('Spinner').length, 0);
  assert.equal(f.historyButton().props.accessibilityHint, 'Opens appointment history');
  await f.tapHistory();
  assert.deepEqual(f.calls, [['keyboard'], ['history', true]]);
  assert.match(f.text(), /Completed consultation/); assert.doesNotMatch(f.text(), /Upcoming consultation|Loading appointment history/);
  assert.deepEqual(f.writes, [['alphastar-mobile:v2:history-notices:patient-a', ['complete:completed']]]);
  assert.equal(f.tree.root.findAllByType('Spinner').length, 0);
  assert.equal(f.historyButton(), undefined);
  assert.equal(f.timers.size, 0);
  await f.close();
});

test('rapid repeated history taps navigate and acknowledge only once', async () => {
  const f = await fixture();
  const press = f.historyButton().props.onPress;
  await act(() => { press(); press(); press(); });
  assert.equal(f.timers.size, 0);
  await f.advance(1500); await f.advance(1500);
  assert.deepEqual(f.calls, [['keyboard'], ['history', true]]); assert.equal(f.writes.length, 1);
  await f.close();
});

test('leaving history cannot trigger delayed navigation after unmount', async () => {
  const f = await fixture(); await f.tapHistory();
  await f.close();
  assert.equal(f.timers.size, 0);
  await f.advance(2000);
  assert.deepEqual(f.calls, [['keyboard'], ['history', true]]); assert.equal(f.writes.length, 1);
});

test('switching patients keeps unread acknowledgements scoped to the active account', async () => {
  const f = await fixture(); await f.tapHistory();
  assert.deepEqual(f.writes, [['alphastar-mobile:v2:history-notices:patient-a', ['complete:completed']]]);
  await f.update({ session: { uid: 'patient-b' }, historyOpen: false, appointments: [{ ...complete, id: 'other' }] });
  assert.equal(f.timers.size, 0); assert.doesNotMatch(f.text(), /Loading appointment history/);
  await f.advance(2000); assert.equal(f.writes.length, 1);
  await f.tapHistory();
  assert.deepEqual(f.writes, [
    ['alphastar-mobile:v2:history-notices:patient-a', ['complete:completed']],
    ['alphastar-mobile:v2:history-notices:patient-b', ['other:completed']],
  ]);
  await f.close();
});

test('history opened through notifications or restored navigation needs no extra delay', async () => {
  const f = await fixture({ historyOpen: true });
  assert.match(f.text(), /Completed consultation/); assert.equal(f.timers.size, 0);
  assert.equal(f.tree.root.findAllByType('Spinner').length, 0); assert.equal(f.historyButton(), undefined);
  await f.update({ historyOpen: false });
  await f.update({ historyOpen: true });
  assert.equal(f.timers.size, 0); assert.match(f.text(), /Completed consultation/);
  await f.advance(2000); assert.deepEqual(f.calls, []); assert.equal(f.writes.length, 0);
  await f.close();
});

test('history opens immediately with the latest records and callback', async () => {
  const f = await fixture();
  const navigations = [];
  await f.update({
    appointments: [complete, { id: 'cancelled', status: 'cancelled', serviceName: 'Cancelled consultation' }],
    onHistoryOpenChange: value => navigations.push(value),
  });
  assert.equal(f.writes.length, 0);
  await f.tapHistory();
  assert.deepEqual(navigations, [true]);
  assert.deepEqual(f.writes[0][1].sort(), ['cancelled:cancelled', 'complete:completed']);
  assert.equal(f.timers.size, 0);
  assert.equal(f.tree.root.findAllByType('Spinner').length, 0);
  await f.close();
});

test('returning to Schedule allows history to open again without a delay', async () => {
  const f = await fixture();
  await f.tapHistory();
  await f.update({ historyOpen: false });
  assert.match(f.text(), /Upcoming consultation/);
  await f.tapHistory();
  assert.match(f.text(), /Completed consultation/);
  assert.deepEqual(f.calls, [['keyboard'], ['history', true], ['keyboard'], ['history', true]]);
  assert.equal(f.timers.size, 0);
  assert.equal(f.tree.root.findAllByType('Spinner').length, 0);
  await f.close();
});

test('both fixed appointment headers have the Security Settings divider and keep their title and back position', () => {
  const source = fs.readFileSync('src/App.tsx', 'utf8');
  const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const securityAst = ts.createSourceFile('SecuritySettings.tsx', fs.readFileSync('src/components/SecuritySettings.tsx', 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  function find(tree, predicate) {
    if (predicate(tree)) return tree;
    return ts.forEachChild(tree, child => find(child, predicate));
  }
  const header = find(ast, node => ts.isJsxElement(node) && node.openingElement.tagName.getText(ast) === 'View'
    && node.openingElement.attributes.getText(ast).includes('styles.appointmentScheduleHeader'));
  assert.ok(header);
  assert.ok(ts.isJsxElement(header.parent) || ts.isParenthesizedExpression(header.parent), 'The divider is in the fixed root header');
  const stylesNode = find(ast, node => ts.isVariableDeclaration(node) && node.name.getText(ast) === 'styles');
  const names = ['notificationHeader', 'mintSectionHeader', 'appointmentScheduleHeader', 'notificationBackButton', 'notificationBackButtonPressed', 'notificationTitle', 'appointmentScheduleHeaderTitle'];
  const properties = stylesNode.initializer.arguments[0].properties.filter(node => names.includes(node.name?.getText(ast)));
  const securityStylesNode = find(securityAst, node => ts.isVariableDeclaration(node) && node.name.getText(securityAst) === 's');
  const securityHeaderNode = securityStylesNode.initializer.arguments[0].properties.find(node => node.name?.getText(securityAst) === 'header');
  const securityHeader = vm.runInNewContext(`({${securityHeaderNode.getText(securityAst)}}).header`, {
    colors: layout.colors, headerDividerShadow: layout.headerDividerShadow,
  });
  const flatten = style => Object.assign({}, ...style.filter(Boolean));
  for (const width of [320, 360, 768]) for (const historyOpen of [false, true]) {
    const styles = vm.runInNewContext(`({${properties.map(node => node.getText(ast)).join(',')}})`, {
      typography, headerDividerShadow: layout.headerDividerShadow, SCREEN: { width }, clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
    });
    const calls = [];
    const result = vm.runInNewContext(ts.transpileModule(`(${header.getText(ast)});`, {
      compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
    }).outputText, {
      React, styles, screen: 'schedule', session, scheduleHistoryOpen: historyOpen, scheduleReturnsToNotifications: false, scheduleReturnsToBooking: false,
      loading: false, View: 'View', Pressable: 'Button', Text: 'Text', AppIcon: 'Icon', closeSchedule: () => calls.push('back'),
    });
    const style = flatten(result.props.style);
    assert.equal(style.borderBottomColor, securityHeader.borderBottomColor);
    assert.equal(style.borderBottomWidth, securityHeader.borderBottomWidth);
    assert.equal(style.backgroundColor, '#c9f7e9'); assert.equal(style.minHeight, 54);
    assert.equal(style.paddingTop, 2); assert.equal(style.flexShrink, 0);
    assert.ok(style.paddingHorizontal >= 16 && style.paddingHorizontal <= 20);
    const [back, title] = React.Children.toArray(result.props.children);
    assert.equal(title.props.children, historyOpen ? 'Appointment History' : 'Appointment Schedule');
    assert.equal(flatten(title.props.style).fontSize, 22); assert.equal(flatten(title.props.style).lineHeight, 30);
    assert.equal(title.props.numberOfLines, 1); assert.equal(title.props.adjustsFontSizeToFit, true);
    assert.equal(back.props.accessibilityLabel, historyOpen ? 'Back to Appointment Schedule' : 'Back to Profile');
    assert.equal(back.props.children.props.name, 'chevron-left');
    assert.equal(back.props.children.props.size, 24); assert.equal(back.props.children.props.color, '#111827');
    back.props.onPress(); assert.deepEqual(calls, ['back']);
  }
});
