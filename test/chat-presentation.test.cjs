const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const presentation = require('./helpers/chat-presentation.cjs');

test('current and saved security-help menu labels display Security Settings in both languages', () => {
  for (const language of ['english', 'tagalog']) for (const label of ['Security Settings', 'PIN and Authenticator Help']) {
    assert.equal(presentation.assistantActionLabel(label, language), 'Security Settings');
  }
});
const source = fs.readFileSync(path.join(__dirname, '../src/App.tsx'), 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function find(predicate, node = ast) { if (predicate(node)) return node; return ts.forEachChild(node, child => find(predicate, child)); }
const plain = value => JSON.parse(JSON.stringify(value));
const styleDeclaration = find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === 'styles');
const chatStyles = styleDeclaration.initializer.arguments[0].properties.filter(node => /^assistant|^typingRow$/.test(node.name?.getText(ast)));
const theme = require('./helpers/theme-layout.cjs');
const styles = vm.runInNewContext(ts.transpileModule(`({${chatStyles.map(node => node.getText(ast)).join(',')}})`, {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText, { typography: new Proxy({}, { get: () => ({}) }), tawkHeaderHeight: 44, ...theme });
const flatten = style => Object.assign({}, ...(Array.isArray(style) ? style.filter(Boolean) : [style]));
const nodes = element => !element || typeof element !== 'object' ? [] : [element, ...React.Children.toArray(element.props?.children).flatMap(nodes)];
function bubble(message, { language = 'english', feedback, isBusy = false, actionsActive = true, now = message.createdAt + 60000 } = {}) {
  const calls = [], actions = [], declaration = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'AssistantBubble');
  class Value { interpolate({ outputRange }) { return outputRange[outputRange.length - 1]; } }
  const context = { ...presentation, React, styles, Image: 'Image', View: 'View', Text: 'Text', Pressable: 'Pressable', AppIcon: 'AppIcon',
    profileLogoImage: 'public-logo', useRef: value => ({ current: value }), useEffect() {},
    Animated: { Value, View: 'AnimatedView' }, Easing: {},
  };
  const fn = vm.runInNewContext(ts.transpileModule(`${declaration.getText(ast)}; AssistantBubble`, {
    compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
  }).outputText, context);
  const tree = fn({ message, language, feedback, isBusy, actionsActive, now, onFeedback: (...args) => calls.push(args), onActionPress: (action, messageId) => actions.push({ action, messageId }) });
  return { tree, nodes: nodes(tree), calls, actions };
}

test('welcome wording matches the website, with generic Patient/Pasyente and no account identity', () => {
  const message = { id: 'welcome', role: 'assistant', text: '', greetingName: 'Private full name', createdAt: 1 };
  assert.equal(presentation.assistantMessageText(message, 'english'), 'Hello, Patient! I’m the Alphastar Help Bot. Choose a topic below or type your question. I’m here to guide you.');
  assert.match(presentation.assistantMessageText(message, 'tagalog'), /^Hello, Pasyente! Ako ang Alphastar Help Bot\./);
  for (const language of ['english', 'tagalog']) {
    const f = bubble(message, { language });
    assert.ok(!f.nodes.some(node => node.props?.children === 'Private full name'));
    assert.ok(f.nodes.some(node => node.type === 'Text' && node.props.children === (language === 'english' ? 'Patient' : 'Pasyente')));
    assert.ok(!f.nodes.some(node => node.props?.accessibilityLabel === 'Was this helpful?'));
  }
});

test('schedule message and reference can be selected and copied without a send action', () => {
  const message = { id: 'schedule-draft', role: 'assistant', text: 'Prepared message — not sent\nReference ID: APT-TEST', createdAt: 1, feedbackEligible: false };
  const f = bubble(message);
  assert.ok(f.nodes.some(node => node.type === 'Text' && node.props.children === message.text && node.props.selectable === true));
  assert.equal(f.actions.length, 0);
  assert.equal(presentation.assistantActionLabel('Prepare schedule message', 'tagalog'), 'Ihanda ang mensahe tungkol sa schedule');
});

test('older topic controls and feedback are hidden while their message text stays readable',()=>{
 const message={id:'previous-topic',role:'assistant',text:'Previous answer stays saved.',createdAt:1,actions:[{id:'main-menu',kind:'quick',label:'Back to Main Menu'}]};
 const old=bubble(message,{actionsActive:false});assert.ok(old.nodes.some(node=>node.props?.children===message.text));
 assert.equal(old.nodes.filter(node=>node.type==='Pressable').length,0);
 const current=bubble(message);const action=current.nodes.find(node=>node.type==='Pressable'&&!node.props.accessibilityLabel);action.props.onPress();
 assert.equal(current.actions[0].messageId,message.id);assert.equal(current.actions[0].action.id,'main-menu');
 assert.equal(presentation.assistantActiveMessageId([message,{id:'patient',role:'patient'}]),'');
 assert.equal(presentation.assistantActiveMessageId([message,{id:'notice',role:'system'}]),message.id);
 assert.equal(presentation.assistantActionLabel('Chat with staff','tagalog'),'Makipag-chat sa staff');
 assert.equal(presentation.assistantActionLabel('Continue with AlphaStar Assistant','english'),'Back to Main Menu');
 assert.equal(presentation.assistantActionLabel('Continue with AlphaStar Assistant','tagalog'),'Balik sa Menu');
});

test('relative timestamps update through minute, hour and day boundaries without altering the sent time', () => {
  const sentAt = new Date(2026, 9, 12, 12, 13).getTime();
  const samples = [[0, 'Just now'], [59999, 'Just now'], [60000, '1 minute ago'], [120000, '2 minutes ago'], [3600000, '1 hour ago'], [7200000, '2 hours ago'], [86400000, '1 day ago'], [172800000, '2 days ago']];
  for (const [elapsed, expected] of samples) {
    assert.equal(presentation.assistantRelativeTime(sentAt, sentAt + elapsed, 'english'), expected);
    const f = bubble({ id: 'reply', role: 'assistant', text: 'Answer', createdAt: sentAt }, { now: sentAt + elapsed });
    assert.ok(f.nodes.some(node => node.props?.children === `${expected} · 12:13 PM`));
  }
  assert.equal(presentation.assistantRelativeTime(sentAt, sentAt - 100, 'english'), 'Just now');
  assert.equal(presentation.assistantRelativeTime(sentAt, sentAt + 60000, 'tagalog'), '1 minuto na');
  assert.equal(presentation.assistantRelativeTime(sentAt, sentAt + 86400000, 'tagalog'), '1 araw na');
});

test('language changes translate bot copies and labels but never patient messages or draft values', () => {
  const patient = { id: 'patient', role: 'patient', text: 'Keep this patient message exactly: Test address 42', createdAt: 1 };
  const reply = { id: 'reply', role: 'assistant', text: 'Original', localizedCopy: { english: 'English explanation', tagalog: 'Tagalog na paliwanag' }, createdAt: 1 };
  for (const language of ['english', 'tagalog', 'taglish']) assert.equal(presentation.assistantMessageText(patient, language), patient.text);
  assert.equal(presentation.assistantMessageText(reply, 'tagalog'), 'Tagalog na paliwanag');
  assert.equal(presentation.assistantMessageText(reply, 'english'), 'English explanation');
  assert.equal(presentation.assistantCopyText({ english: 'English', tagalog: 'Tagalog', taglish: 'Mixed wording' }, 'taglish'), 'Tagalog');
  assert.equal(presentation.assistantActionLabel('About Alphastar', 'tagalog'), 'Tungkol sa Alphastar');
  assert.equal(presentation.assistantActionLabel('About Alphastar', 'english'), 'About Alphastar');
  assert.equal(presentation.assistantActionLabel('Unmapped service value', 'tagalog'), 'Unmapped service value');
  assert.match(presentation.assistantMessageText({ role: 'assistant', text: 'Full name: Test Patient\nNote: Patient wording stays unchanged' }, 'tagalog'), /^Buong pangalan: Test Patient\nNote: Patient wording stays unchanged$/);
});

test('patient message has a right-side Me/Ako avatar and its own timestamp', () => {
  for (const language of ['english', 'tagalog']) {
    const f = bubble({ id: 'patient', role: 'patient', text: 'Question', createdAt: 1 }, { language });
    const avatar = f.nodes.find(node => node.type === 'View' && node.props.style === styles.assistantPatientAvatar);
    assert.ok(avatar);
    assert.equal(avatar.props.importantForAccessibility, 'no-hide-descendants');
    assert.equal(avatar.props.children.props.children, language === 'english' ? 'Me' : 'Ako');
    const avatarStyle = flatten(avatar.props.style);
    assert.equal(avatarStyle.right, 0); assert.equal(avatarStyle.width, 32); assert.equal(avatarStyle.height, 32);
    assert.equal(avatarStyle.borderRadius, 16); assert.equal(avatarStyle.backgroundColor, '#0d847b');
    assert.equal(styles.assistantPatientWrap.paddingRight, 40);
    assert.equal(styles.assistantPatientTimestamp.textAlign, 'right');
  }
});

test('thumbs up/down have accessible labels, selection state, and one-vote disabled feedback', () => {
  const message = { id: 'reply', role: 'assistant', text: 'Answer', createdAt: 1 };
  const f = bubble(message);
  const positive = f.nodes.find(node => node.props?.accessibilityLabel === 'Yes, That Helped');
  const negative = f.nodes.find(node => node.props?.accessibilityLabel === 'No, I Still Need Help');
  positive.props.onPress(); negative.props.onPress();
  assert.deepEqual(f.calls, [['reply', 'helpful'], ['reply', 'unhelpful']]);
  for (const vote of ['helpful', 'unhelpful']) {
    const rated = bubble(message, { feedback: vote });
    const buttons = rated.nodes.filter(node => node.type === 'Pressable' && /Help/.test(node.props.accessibilityLabel || ''));
    assert.equal(buttons.length, 2);
    assert.ok(buttons.every(node => node.props.disabled));
    assert.equal(buttons.filter(node => node.props.accessibilityState.selected).length, 1);
  }
  assert.ok(!bubble({ ...message, role: 'patient' }).nodes.some(node => /Help/.test(node.props?.accessibilityLabel || '')));
  assert.ok(!bubble({ ...message, feedbackEligible: false }).nodes.some(node => /Help/.test(node.props?.accessibilityLabel || '')));
});

test('topic buttons use website teal/white styling, remain 44px tappable, and show busy state', () => {
  assert.equal(styles.assistantHeader.backgroundColor, '#0d847b');
  assert.equal(styles.assistantHeaderTitle.color, '#ffffff');
  assert.equal(styles.assistantHeaderTitle.fontSize, 12);
  assert.equal(styles.assistantLanguageText.textDecorationLine, undefined);
  assert.equal(styles.assistantLanguageButton.minHeight, 44);
  assert.equal(styles.assistantLanguageFrame.height, 32);
  assert.equal(styles.assistantLanguageFrame.gap, 5);
  assert.equal(styles.assistantLanguageFrame.borderWidth, 1);
  assert.equal(styles.assistantLanguageFrame.borderColor, '#ffffff');
  assert.equal(styles.assistantLanguageFrame.borderRadius, 6);
  assert.equal(styles.assistantLanguageText.color, '#ffffff');
  assert.equal(styles.assistantActionButton.backgroundColor, '#0d847b');
  assert.equal(styles.assistantActionText.color, '#ffffff');
  assert.equal(styles.assistantActionButton.minHeight, 44);
  assert.equal(styles.assistantComposer.minHeight, 44);
  const f = bubble({ id: 'reply', role: 'assistant', text: 'Answer', createdAt: 1,
    actions: [{ id: 'about', kind: 'quick', label: 'About Alphastar' }, { id: 'open-records', kind: 'quick', label: 'Go to Medical Records' }] }, { isBusy: true });
  const actions = f.nodes.filter(node => node.type === 'Pressable' && !node.props.accessibilityLabel);
  assert.equal(actions[0].props.disabled, true, 'Repeated browse taps cannot queue duplicate replies');
  assert.equal(actions[1].props.disabled, false, 'Explicit page navigation can preserve the pending reply');
  assert.equal(presentation.CHAT_INTRO_DELAY_MS, 1000);
  assert.equal(presentation.CHAT_TOPIC_DELAY_MS, 1500);
});

test('message column and action card fit the compact popup on small phones and tablets', () => {
  for (const viewportWidth of [280, 320, 360, 390, 414, 768, 1024]) {
    const popup = Math.min(380, viewportWidth - 24), inner = popup - 2 - 20;
    const botContent = inner - styles.assistantBotMessageWrap.paddingLeft;
    const buttons = botContent - styles.assistantActionWrap.padding * 2 - 2;
    assert.ok(buttons >= 120, `${viewportWidth}: topic label has usable width`);
    assert.ok(inner - styles.assistantPatientWrap.paddingLeft - styles.assistantPatientWrap.paddingRight >= 100);
    assert.equal(styles.assistantBody.minHeight, 0);
    assert.equal(styles.assistantMessages.flex, 1);
    assert.equal(styles.assistantMessageContent.width, '100%');
  }
});

test('language commands are explicit, and feedback wording never claims an external submission', () => {
  for (const text of ['Tagalog', 'tagalog po', 'Use Tagalog', 'Filipino please']) assert.equal(presentation.assistantRequestedLanguage(text), 'tagalog');
  for (const text of ['English', 'English please', 'switch to English']) assert.equal(presentation.assistantRequestedLanguage(text), 'english');
  assert.equal(presentation.assistantRequestedLanguage('My English address must stay unchanged'), undefined);
  assert.match(presentation.assistantFeedbackCopy('helpful').english, /stays in this chat only/);
  assert.match(presentation.assistantFeedbackCopy('unhelpful').tagalog, /magtanong ulit/);
});

test('feedback shows understandable Yes/Not yet labels and a translated acknowledgement after voting', () => {
  const message = { id: 'answer', role: 'assistant', text: 'Answer', createdAt: 1 };
  for (const [language, yes, notYet] of [['english', 'Yes', 'Not yet'], ['tagalog', 'Oo', 'Hindi pa']]) {
    const f = bubble(message, { language });
    assert.ok(f.nodes.some(node => node.props?.children === yes));
    assert.ok(f.nodes.some(node => node.props?.children === notYet));
    const rated = bubble(message, { language, feedback: 'unhelpful' });
    assert.ok(rated.nodes.some(node => node.props?.accessibilityLiveRegion === 'polite'));
    assert.equal(styles.assistantFeedbackButtons.flexWrap, 'wrap');
    assert.ok(styles.assistantRatingButton.minHeight >= 44);
    assert.ok(styles.assistantRatingButton.minWidth >= 44);
    assert.equal(styles.assistantRatingButton.height, undefined, 'Longer text does not get a fixed-height clipping box');
  }
});

test('the mobile translation icon matches the website geometry and does not intercept taps', () => {
  const module = { exports: {} };
  const iconSource = fs.readFileSync(path.join(__dirname, '../src/components/ChatTranslationIcon.tsx'), 'utf8');
  vm.runInNewContext(ts.transpileModule(iconSource, {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, {
    exports: module.exports, module,
    require: name => name === 'react-native-svg' ? { __esModule: true, default: 'Svg', Rect: 'Rect', Path: 'Path' } : require(name),
  });
  const icon = module.exports.default();
  assert.equal(icon.type, 'Svg');
  assert.equal(icon.props.width, 18); assert.equal(icon.props.height, 18);
  assert.equal(icon.props.viewBox, '0 0 28 28');
  assert.equal(icon.props.accessible, false); assert.equal(icon.props.pointerEvents, 'none');
  const shapes = React.Children.toArray(icon.props.children);
  assert.deepEqual(shapes.map(shape => shape.type), ['Rect', 'Path', 'Rect', 'Path']);
  assert.equal(shapes[0].props.stroke, '#ffffff');
  assert.equal(shapes[2].props.fill, '#ffffff');
  assert.equal(shapes[3].props.stroke, '#0d847b');
  assert.equal(shapes[3].props.d, 'm15.5 22.5 3.5-7 3.5 7M16.5 20.5h5');
});
