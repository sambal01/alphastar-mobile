const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
const { colors } = require('./helpers/theme-layout.cjs');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const source = fs.readFileSync('src/App.tsx', 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function find(predicate, node = ast) {
  if (predicate(node)) return node;
  return ts.forEachChild(node, child => find(predicate, child));
}
const component = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'Notifications');
const styleNames = new Set();
function collectStyles(node) {
  if (ts.isPropertyAccessExpression(node) && node.expression.getText(ast) === 'styles') styleNames.add(node.name.text);
  ts.forEachChild(node, collectStyles);
}
collectStyles(component);
const stylesNode = find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === 'styles');
const styleProperties = stylesNode.initializer.arguments[0].properties.filter(node => styleNames.has(node.name?.getText(ast)));
const categories = find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === 'notificationCategories');
const functions = ['notificationCategoryId', 'notificationIconName', 'formatNotificationTime', 'isNotificationRead']
  .map(name => find(node => ts.isFunctionDeclaration(node) && node.name?.text === name).getText(ast));
const compiled = ts.transpileModule(`const ${categories.getText(ast)};
  ${functions.join('\n')}
  ${component.getText(ast)}
  exports.Notifications = Notifications;`, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
}).outputText;
const flatten = style => Array.isArray(style) ? Object.assign({}, ...style.filter(Boolean)) : style;

async function fixture(notifications = [], { width = 360, isBusy = false } = {}) {
  const styles = vm.runInNewContext(`({${styleProperties.map(node => node.getText(ast)).join(',')}})`, {
    typography: {}, SCREEN: { width, height: 800 }, StyleSheet: { hairlineWidth: 0.5 },
    clamp: (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value)),
  });
  const calls = [], exports = {};
  vm.runInNewContext(compiled, { exports, colors, styles, React,
    View: 'View', Text: 'Text', Pressable: 'Button', AppIcon: 'Icon',
  });
  let tree;
  await act(() => { tree = create(React.createElement(exports.Notifications, {
    notifications, isBusy,
    onBack: () => calls.push(['back']),
    onReadAll: () => calls.push(['read-all']),
    onOpenNotification: notice => calls.push(['open', notice]),
  })); });
  return {
    tree, styles, calls,
    row: title => tree.root.findByProps({ accessibilityLabel: title }),
    markRead: () => tree.root.findAllByType('Button').find(node => node.findAllByType('Text')
      .some(text => text.props.children === 'Mark as Read')),
    text: () => JSON.stringify(tree.toJSON()),
    close: () => act(() => tree.unmount()),
  };
}
function assertTransparent(style) {
  assert.equal(style.backgroundColor, 'transparent');
  for (const key of ['borderRadius', 'borderWidth', 'shadowColor', 'shadowOpacity', 'shadowRadius', 'elevation']) {
    assert.equal(style[key], undefined, `No decorated icon backdrop: ${key}`);
  }
}

test('every notification type renders its original icon with no background box across phone widths', async () => {
  const types = [
    ['appointment_confirmed', 'calendar'], ['queue_ready', 'clock'], ['record_reviewed', 'file-text'],
    ['result_ready', 'file-text'], ['payment_received', 'credit-card'], ['promo', 'tag'],
    ['support_message', 'message-circle'], ['security', 'shield'], ['unknown', 'bell'],
  ];
  for (const width of [316, 320, 360, 390, 480, 768]) {
    const notices = types.map(([type], index) => ({ id: `${index}`, type, title: `Notice ${index}`, isRead: true }));
    const f = await fixture(notices, { width });
    types.forEach(([, name], index) => {
      const row = f.row(`Notice ${index}`);
      const icon = row.findByType('Icon');
      const style = flatten(icon.parent.props.style);
      assertTransparent(style);
      assert.equal(icon.props.name, name);
      assert.equal(icon.props.size, 20);
      assert.equal(icon.props.color, colors.muted);
      assert.equal(style.width, Math.round(Math.max(38, Math.min(42, width * 0.102))));
      assert.equal(style.height, style.width);
      assert.equal(style.marginRight, Math.round(Math.max(12, Math.min(14, width * 0.033))));
      assert.equal(style.alignItems, 'center'); assert.equal(style.justifyContent, 'center');
    });
    await f.close();
  }
});

test('empty notification state keeps the bell and spacing without its old gray background', async () => {
  const f = await fixture();
  const bell = f.tree.root.findByProps({ name: 'bell' });
  const style = flatten(bell.parent.props.style);
  assertTransparent(style);
  assert.equal(bell.props.size, 28); assert.equal(bell.props.color, '#8c949b');
  assert.equal(style.width, 56); assert.equal(style.height, 56); assert.equal(style.marginBottom, 18);
  assert.match(f.text(), /No recent updates/);
  assert.equal(f.markRead().props.disabled, true);
  await f.close();
});

test('unread indicators and read styling remain intact beside the transparent icons', async () => {
  const notices = [
    { id: 'unread', type: 'appointment', title: 'Unread appointment' },
    { id: 'read', type: 'record', title: 'Read record', readAt: '2026-10-08T01:00:00Z' },
  ];
  const f = await fixture(notices);
  assert.equal(f.tree.root.findAllByProps({ style: f.styles.notificationUpdateUnreadDot }).length, 1);
  assert.equal(f.styles.notificationUpdateUnreadDot.backgroundColor, '#ef4444');
  assert.equal(f.styles.notificationUpdateUnreadDot.width, 10);
  assert.equal(f.styles.notificationUpdateUnreadDot.height, 10);
  assert.equal(flatten(f.row('Unread appointment').props.style({ pressed: false })).backgroundColor, '#ffffff');
  assert.equal(flatten(f.row('Read record').props.style({ pressed: true })).backgroundColor, '#f7fbff');
  assert.equal(f.markRead().props.disabled, false);
  await f.close();
});

test('notification order, text, Back, Mark as Read and item navigation are unchanged', async () => {
  const old = { id: 'old', type: 'record', title: 'Old record', message: 'Original record message', createdAt: '2026-10-01T00:00:00Z' };
  const recent = { id: 'recent', type: 'appointment', title: 'Recent appointment', message: 'Original appointment message', createdAt: '2026-10-08T00:00:00Z' };
  const notices = [old, recent];
  const f = await fixture(notices);
  const rows = f.tree.root.findAllByType('Button').filter(node => ['Old record', 'Recent appointment'].includes(node.props.accessibilityLabel));
  assert.deepEqual(rows.map(row => row.props.accessibilityLabel), ['Recent appointment', 'Old record']);
  assert.deepEqual(notices, [old, recent], 'Rendering must not reorder the stored notifications');
  assert.match(f.text(), /Original record message/); assert.match(f.text(), /Original appointment message/);
  await act(() => rows[0].props.onPress());
  await act(() => f.markRead().props.onPress());
  await act(() => f.tree.root.findByProps({ accessibilityLabel: 'Go back' }).props.onPress());
  assert.deepEqual(f.calls, [['open', recent], ['read-all'], ['back']]);
  await f.close();
});

test('read-all remains disabled for read notifications or while a request is in progress', async () => {
  for (const options of [{ notice: { isRead: true }, isBusy: false }, { notice: { read: true }, isBusy: false },
    { notice: { readAt: '2026-10-08T00:00:00Z' }, isBusy: false }, { notice: {}, isBusy: true }]) {
    const f = await fixture([{ id: 'notice', title: 'Clinic update', ...options.notice }], options);
    assert.equal(f.markRead().props.disabled, true);
    await f.close();
  }
});
