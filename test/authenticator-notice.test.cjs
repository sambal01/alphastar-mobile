const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

async function fixture({ disk = new Map(), read, write, uid = 'patient-a', savedSeen = false, ready = true } = {}) {
  const writes = [];
  const mod = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/useAuthenticatorNotice.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { module: mod, exports: mod.exports, require(name) {
    if (name === 'react') return React;
    if (name === './cache') return {
      readCache: read || (async key => disk.get(key) ?? null),
      async writeCache(key, value) { writes.push([key, value]); if (write) await write(key, value); else disk.set(key, value); },
    };
    throw new Error(name);
  } });
  let notice, tree;
  function Probe(props) { notice = mod.exports.useAuthenticatorNotice(props.uid, props.savedSeen, props.ready); return React.createElement('Notice', { unread: notice.hasUnread }); }
  await act(async () => { tree = create(React.createElement(Probe, { uid, savedSeen, ready })); });
  return { disk, writes, tree, current: () => notice,
    async seen() { await act(async () => notice.markSeen()); },
    async switchPatient(nextUid) { await act(async () => tree.update(React.createElement(Probe, { uid: nextUid }))); },
    async update(nextUid, savedSeen, ready) { await act(async () => tree.update(React.createElement(Probe, { uid: nextUid, savedSeen, ready }))); },
    async close() { await act(() => tree.unmount()); },
  };
}

test('notice clears immediately, survives app reopening, and stays isolated by patient', async () => {
  const disk = new Map();
  let f = await fixture({ disk }); assert.equal(f.current().hasUnread, true);
  await f.seen(); assert.equal(f.current().hasUnread, false);
  assert.equal(f.writes.length, 1); assert.equal(f.writes[0][1], true, 'Only a seen boolean is stored');
  await f.close(); f = await fixture({ disk }); assert.equal(f.current().hasUnread, false);
  await f.switchPatient('patient-b'); assert.equal(f.current().hasUnread, true);
  await f.switchPatient(undefined); assert.equal(f.current().hasUnread, false);
  await f.switchPatient('patient-a'); assert.equal(f.current().hasUnread, false); await f.close();
});

test('a late storage read never restores a dismissed red dot', async () => {
  let finish;
  const f = await fixture({ read: () => new Promise(resolve => { finish = resolve; }) });
  assert.equal(f.current().hasUnread, false, 'Wait for saved preferences without flashing a dot');
  await f.seen(); await act(async () => finish(null));
  assert.equal(f.current().hasUnread, false); assert.equal(f.writes.length, 1); await f.close();
});

test('account switching ignores old reads and stale acknowledgement callbacks', async () => {
  const reads = new Map();
  const f = await fixture({ read: key => new Promise(resolve => reads.set(key, resolve)) });
  const oldSeen = f.current().markSeen;
  await f.switchPatient('patient-b'); await act(async () => oldSeen()); assert.equal(f.writes.length, 0);
  const keyB = [...reads.keys()].find(key => key.endsWith('patient-b'));
  await act(async () => reads.get(keyB)(null)); assert.equal(f.current().hasUnread, true);
  const keyA = [...reads.keys()].find(key => key.endsWith('patient-a'));
  await act(async () => reads.get(keyA)(true)); assert.equal(f.current().hasUnread, true);
  await f.seen(); assert.equal(f.current().hasUnread, false); assert.equal(f.writes[0][0], keyB); await f.close();
});

test('storage failures do not block settings or revive a notice during this session', async () => {
  const f = await fixture({ read: async () => { throw new Error('Unavailable'); }, write: async () => { throw new Error('Unavailable'); } });
  assert.equal(f.current().hasUnread, true); await f.seen(); assert.equal(f.current().hasUnread, false);
  await f.switchPatient('patient-b'); assert.equal(f.current().hasUnread, true);
  await f.switchPatient('patient-a'); assert.equal(f.current().hasUnread, false); await f.close();
});

test('unmount ignores unfinished reads; malformed stored values cannot mark the feature seen', async () => {
  let finish;
  const f = await fixture({ read: () => new Promise(resolve => { finish = resolve; }) });
  await f.close(); await act(async () => finish(true)); assert.equal(f.tree.toJSON(), null);
  for (const value of ['true', {}, 1, false]) {
    const malformed = await fixture({ read: async () => value });
    assert.equal(malformed.current().hasUnread, true); await malformed.close();
  }
});

test('Profile and Security Settings share one notice state and only opening Authenticator acknowledges it', () => {
  const app = fs.readFileSync('src/App.tsx', 'utf8');
  assert.match(app, /useAuthenticatorNotice\(\s*session\?\.uid,[\s\S]*?profileAttentionReady/);
  assert.match(app, /<Profile\s+authenticatorNoticeUnread=\{authenticatorNoticeUnread\}/);
  assert.match(app, /<SecuritySettings[\s\S]*?authenticatorNoticeUnread=\{authenticatorNoticeUnread\} onOpenAuthenticator=\{acknowledgeAuthenticatorNotice\}/);
  assert.match(app, /<MenuRow attention=\{authenticatorNoticeUnread\} attentionLabel="New authenticator option"[\s\S]*?text="Security Settings"/);
  const security = fs.readFileSync('src/components/SecuritySettings.tsx', 'utf8');
  assert.match(security, /if \(nextPage === "authenticator"\) onOpenAuthenticator\?\.\(\)/);
  assert.doesNotMatch(fs.readFileSync('src/lib/useAuthenticatorNotice.ts', 'utf8'), /loadPatientAuthenticatorStatus|enablePatientAuthenticator|disablePatientAuthenticator/);
});

test('Profile renders the authenticator dot separately from the existing address warning and clears it from shared state', async () => {
  const source = fs.readFileSync('src/App.tsx', 'utf8');
  const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const functions = [];
  function collect(node) {
    if (ts.isFunctionDeclaration(node) && ['Profile', 'MenuRow'].includes(node.name?.text)) functions.push(node.getText(ast));
    ts.forEachChild(node, collect);
  }
  collect(ast); assert.equal(functions.length, 2);
  const scope = {
    React, useRef: React.useRef, View: 'View', Text: 'Text', Image: 'Image', Pressable: 'Button', AppIcon: 'Icon',
    styles: { menuAttentionDot: { width: 10, height: 10, backgroundColor: '#d92d20' } }, profileLogoImage: 'logo',
    missingHomeAddressFields: () => ['city'],
  };
  vm.runInNewContext(ts.transpileModule(functions.join('\n'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React },
  }).outputText, scope);
  const opened = [];
  const props = { profile: {}, profileNeedsAttention: true, patientName: 'Sample Patient', email: 'patient@example.test', detailsOpen: false, onOpen: value => opened.push(value) };
  let tree;
  await act(() => { tree = create(React.createElement(scope.Profile, { ...props, authenticatorNoticeUnread: true })); });
  assert.equal(tree.root.findAllByProps({ accessibilityLabel: 'New authenticator option' }).length, 1);
  assert.equal(tree.root.findAllByProps({ accessibilityLabel: 'Home address required' }).length, 1);
  const row = tree.root.findAllByType('Button').find(node => node.props.accessibilityLabel === 'Security Settings, New authenticator option');
  await act(() => row.props.onPress()); assert.deepEqual(opened, ['securitySettings']);
  assert.equal(tree.root.findAllByProps({ accessibilityLabel: 'New authenticator option' }).length, 1, 'Opening Security Settings alone does not acknowledge Authenticator');
  await act(() => tree.update(React.createElement(scope.Profile, { ...props, authenticatorNoticeUnread: false })));
  assert.equal(tree.root.findAllByProps({ accessibilityLabel: 'New authenticator option' }).length, 0);
  assert.equal(tree.root.findAllByProps({ accessibilityLabel: 'Home address required' }).length, 1);
  await act(() => tree.update(React.createElement(scope.Profile, { ...props, authenticatorNoticeUnread: false, profileNeedsAttention: false })));
  assert.equal(tree.root.findAllByProps({ accessibilityLabel: 'Home address required' }).length, 0, 'No profile dot while loading or after completion');
  await act(() => tree.unmount());
});

test('a saved account acknowledgment restores with an empty device cache and never flashes a notice on login', async () => {
  let finish;
  const f = await fixture({ savedSeen: true, ready: false, read: () => new Promise(resolve => { finish = resolve; }) });
  assert.equal(f.current().hasUnread, false);
  await act(async () => finish(null));
  await f.update('patient-a', true, true);
  assert.equal(f.current().hasUnread, false);
  await f.update('patient-a', false, true);
  assert.equal(f.current().hasUnread, false, 'A stale profile snapshot cannot revive an acknowledged dot');
  await f.switchPatient(undefined); await f.update('patient-a', false, true);
  assert.equal(f.current().hasUnread, false, 'Logout/login does not reset the notice');
  await f.close();
});

test('unseen notices wait for the current profile; other accounts never inherit its acknowledgment', async () => {
  const f = await fixture({ ready: false });
  assert.equal(f.current().hasUnread, false, 'No dot on loading placeholders');
  await f.update('patient-a', false, true); assert.equal(f.current().hasUnread, true);
  await f.seen();
  await f.update('patient-b', false, false); assert.equal(f.current().hasUnread, false);
  await f.update('patient-b', false, true); assert.equal(f.current().hasUnread, true);
  await f.update('patient-a', false, true); assert.equal(f.current().hasUnread, false);
  await f.close();
});
