const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript');
const React = require('react'), { act, create } = require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
function load(file, imports = {}) {
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true,
  } }).outputText, { module, exports: module.exports, require: name => name === 'react' ? React : imports[name] });
  return module.exports;
}
const assistant = load('src/lib/clinicAssistant.ts');
const support = load('src/lib/supportMessage.ts', { './clinicAssistant': assistant });
const Form = load('src/components/SupportMessageForm.tsx', { 'react-native': {
  View: 'View', Text: 'Text', TextInput: 'Input', Pressable: 'Button', StyleSheet: { create: value => value },
}, './AppIcon': { default: 'Icon', __esModule: true }, '../theme/typography': { typography: {} }, '../lib/supportMessage': support }).default;

test('support message preparation validates topic, comment, reviewed consent and private details', () => {
  const ready = { topic: 'app', comments: 'The schedule screen does not open.', reviewed: true };
  for (const changes of [{ topic: '' }, { comments: '' }, { comments: 'a'.repeat(601) }, { reviewed: false },
    { comments: 'PIN: 123456' }, { comments: 'password is SyntheticSecret' }, { comments: 'patient@example.test' },
    { comments: 'Call 09123456789' }, { comments: 'My diagnosis: private result' }]) {
    assert.ok(support.prepareSupportMessage({ ...ready, ...changes }).error, JSON.stringify(changes));
  }
  const prepared = support.prepareSupportMessage(ready);
  assert.match(prepared.message, /Topic: App \/ sign-in problem/); assert.match(prepared.message, /schedule screen does not open/);
  assert.doesNotMatch(prepared.message, /PAT-|APT-|patient@example/);
  assert.match(support.prepareSupportMessage(ready, 'tagalog').message, /Tungkol sa:/);
  assert.ok(support.prepareSupportMessage({ ...ready, comments: 'I cannot breathe' }).error);
});

async function fixture({ language = 'english' } = {}) {
  let tree, current; const prepared = [], cancelled = [];
  function Parent() {
    const [draft, setDraft] = React.useState(support.blankSupportMessage()); current = draft;
    return React.createElement(Form, { draft, language, onChange: setDraft,
      onPrepare: message => prepared.push(message), onCancel: () => cancelled.push(true) });
  }
  await act(() => { tree = create(React.createElement(Parent)); });
  return { tree, prepared, cancelled, current: () => current,
    async pressText(text) { const node = tree.root.findAllByType('Button').find(button => button.findAllByType('Text').some(label => label.props.children === text)); assert.ok(node, text); await act(() => node.props.onPress()); },
    async comment(text) { await act(() => tree.root.findByType('Input').props.onChangeText(text)); },
    async review() { await act(() => tree.root.findByProps({ accessibilityRole: 'checkbox' }).props.onPress()); },
    async close() { await act(() => tree.unmount()); },
  };
}

test('reference-style form offers all topics, checks review again after edits and only prepares on explicit tap', async () => {
  const f = await fixture();
  assert.ok(f.tree.root.findAllByType('Text').some(node => node.props.children === 'Message for staff'));
  await f.pressText('Choose a topic...');
  assert.equal(f.tree.root.findAllByProps({ accessibilityRole: 'radio' }).length, 6);
  await f.pressText('Home-service request'); await f.comment('I need help checking my request.');
  await f.pressText('Prepare message'); assert.equal(f.prepared.length, 0);
  assert.match(f.tree.root.findByProps({ accessibilityRole: 'alert' }).props.children, /checked your message/);
  await f.review(); assert.equal(f.current().reviewed, true);
  await f.comment('I need help checking the request status.'); assert.equal(f.current().reviewed, false);
  await f.review(); await f.pressText('Prepare message'); assert.equal(f.prepared.length, 1);
  assert.match(f.prepared[0], /Topic: Home-service request/); assert.equal(f.cancelled.length, 0);
  const input = f.tree.root.findByType('Input'); assert.equal(input.props.maxLength, 600); assert.equal(input.props.multiline, true);
  await f.pressText('Cancel'); assert.equal(f.cancelled.length, 1); await f.close();
});

test('support form separates English/Tagalog labels and renders a white outlined card with teal prepare action', async () => {
  const f = await fixture({ language: 'tagalog' });
  await f.pressText('Pumili ng paksa...'); await f.pressText('Problema sa app / login');
  await f.comment('Hindi mabuksan ang app.'); await f.review(); await f.pressText('Gumawa ng message');
  assert.match(f.prepared[0], /Tungkol sa: Problema sa app/);
  const prepare = f.tree.root.findAllByType('Button').find(node => node.findAllByType('Text').some(text => text.props.children === 'Gumawa ng message'));
  assert.equal(prepare.props.style[0].backgroundColor, '#0d847b'); assert.ok(prepare.props.style[0].minHeight >= 44);
  const checkbox = f.tree.root.findByProps({ accessibilityRole: 'checkbox' }); assert.equal(checkbox.props.accessibilityState.checked, true);
  await f.close();
});

test('typed support preparation routes to the form without stealing schedule-specific prepared-message requests', () => {
  assert.equal(assistant.resolveClinicAssistantTopic('prepare a support message'), 'support-message');
  assert.equal(assistant.resolveClinicAssistantTopic('gumawa ng mensahe para sa staff'), 'support-message');
  assert.equal(assistant.resolveClinicAssistantTopic('prepare a message about my appointment schedule'), 'schedule-message');
});
