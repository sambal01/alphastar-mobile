const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const source = fs.readFileSync('src/App.tsx', 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const compile = code => ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS } }).outputText;
function load(file) { const exports = {}; vm.runInNewContext(compile(fs.readFileSync(file, 'utf8')), { exports }); return exports; }
const { privacyPolicyNotice, termsAndConditionsNotice, LEGAL_NOTICES_UPDATED } = load('src/lib/legalNotices.ts');
const { patientNavigation } = load('src/lib/patientNavigation.ts');
function find(predicate, node = ast) { if (predicate(node)) return node; return ts.forEachChild(node, child => find(predicate, child)); }
function all(predicate, node = ast) { const out = predicate(node) ? [node] : []; ts.forEachChild(node, child => { out.push(...all(predicate, child)); }); return out; }
function declaration(name) { return find(node => ts.isFunctionDeclaration(node) && node.name?.text === name).getText(ast); }
const nodes = element => !element || typeof element !== 'object' ? [] : [element, ...React.Children.toArray(element.props?.children).flatMap(nodes)];
const text = element => typeof element === 'string' || typeof element === 'number' ? String(element) : React.Children.toArray(element?.props?.children).map(text).join('');
const styleNode = find(node => ts.isVariableDeclaration(node) && node.name?.getText(ast) === 'styles');
const theme = require('./helpers/theme-layout.cjs');
const typography = load('src/theme/typography.ts').typography;
const styleNames = /^(privacy|legalNotice|notificationHeader$|notificationBackButton$|notificationBackButtonPressed$|notificationTitle$|patientSectionHeader$)/;
const styles = vm.runInNewContext(compile(`({${styleNode.initializer.arguments[0].properties.filter(node => styleNames.test(node.name?.getText(ast))).map(node => node.getText(ast)).join(',')}})`), {
  ...theme, typography, SCREEN: { width: 320, height: 700 }, clamp: (value, low, high) => Math.min(high, Math.max(low, value)),
});
const flattened = style => Object.assign({}, ...(Array.isArray(style) ? style.filter(Boolean) : [style]));
function renderNotice(notice, width = 320, rejectLink = false) {
  const opened = [], alerts = [];
  const context = { React, exports: {}, styles, View: 'View', Text: 'Text', Image: 'Image', Pressable: 'Pressable', profileLogoImage: 'public-logo',
    useWindowDimensions: () => ({ width }), Linking: { openURL(url) { opened.push(url); return rejectLink ? Promise.reject(new Error('No mail app')) : Promise.resolve(); } },
    Alert: { alert(...args) { alerts.push(args); } }, privacyPolicyNotice, termsAndConditionsNotice,
  };
  vm.runInNewContext(compile(['PatientLegalNoticeContent', 'PrivacyPolicy', 'TermsAndConditions'].map(declaration).join('\n') + '\nglobalThis.renderNotice = PatientLegalNoticeContent; globalThis.privacy = PrivacyPolicy; globalThis.terms = TermsAndConditions;'), context);
  const tree = context.renderNotice({ notice });
  return { tree, nodes: nodes(tree), opened, alerts, context };
}

test('privacy and terms have one content revision, unique readable sections, and safe reference/contact links', () => {
  assert.equal(LEGAL_NOTICES_UPDATED, 'November 17, 2026');
  for (const notice of [privacyPolicyNotice, termsAndConditionsNotice]) {
    assert.equal(notice.updatedAt, LEGAL_NOTICES_UPDATED);
    assert.ok(notice.introduction.length > 60);
    assert.ok(notice.sections.length >= 10);
    assert.equal(new Set(notice.sections.map(section => section.id)).size, notice.sections.length);
    for (const section of notice.sections) {
      assert.ok(section.title && section.body);
      for (const link of section.links || []) assert.ok(link.url.startsWith('https://') || link.url === 'mailto:info@alphastarlabclinic.com');
    }
    assert.doesNotMatch(JSON.stringify(notice), /Globe|Subscriber|SIM card|indemnify|charge.?back|tawk\.?to|agent support/i);
  }
});

test('privacy covers current app features without claiming blanket consent, all-cache encryption, instant deletion, or server retention periods', () => {
  const sections = Object.fromEntries(privacyPolicyNotice.sections.map(section => [section.id, [section.body, ...(section.bullets || [])].join(' ')]));
  for (const id of ['scope', 'information', 'purposes', 'access', 'providers', 'drafts', 'security', 'chat', 'staff-chat', 'records', 'retention', 'choices', 'minors', 'contact', 'updates']) assert.ok(sections[id]);
  assert.match(sections.drafts, /seven-day window/);
  assert.match(sections.drafts, /Not every cached copy uses the draft encryption layer/);
  assert.match(sections.retention, /does not delete your clinic account/);
  assert.match(sections.retention, /does not specify a fixed retention period/);
  assert.match(sections.purposes, /not blanket consent/);
  assert.match(sections.security, /ten minutes/);
  assert.match(sections.security, /Google manages the Google account password/);
  assert.match(sections.chat, /saved encrypted on this device, separately for each patient account/);
  assert.match(sections.chat, /no automatic expiry and remains after logout/);
  assert.match(sections.chat, /Closing chat or a storage error does not clear the conversation/);
  assert.doesNotMatch(sections.chat, /Clear Chat/);
  assert.match(sections.chat, /rule-based English\/Tagalog guides, not a generative AI service/);
  assert.match(sections['staff-chat'], /your account name, email and patient identifier are shared/);
  assert.match(sections['staff-chat'], /Your Help Bot transcript is not automatically shared/);
  assert.match(sections['staff-chat'], /authorized clinic staff/);
  assert.match(sections['staff-chat'], /ratings and comments are optional/);
  assert.match(sections['staff-chat'], /does not delete the saved staff transcript/);
  assert.match(sections['staff-chat'], /feedback controls is visible to authorized clinic staff/);
  assert.match(sections.chat, /not backed up or synchronized to another device/);
  assert.match(sections.records, /outside the app's access controls/);
  assert.match(sections.records, /Medical Form History/);
  assert.match(sections.records, /Patient access is view-only/);
  assert.match(sections.records, /attached 1x1 patient photo/);
  assert.match(sections.records, /saves it to Downloads rather than opening a sharing screen/);
  assert.match(sections.notifications, /lock screen/);
  assert.doesNotMatch(sections.chat, /Prepare a Support Message|Appointment details/);
  assert.ok(privacyPolicyNotice.sections.find(section => section.id === 'choices').links.some(link => link.url === 'https://privacy.gov.ph/data-privacy-act/'));
});

test('terms describe current forms, read-only results, medical limits and respectful use without payment penalties or rights waivers', () => {
  const sections = Object.fromEntries(termsAndConditionsNotice.sections.map(section => [section.id, section.body]));
  assert.match(sections.purpose, /does not provide appointment booking, patient queue management, or home-service requests/);
  assert.match(sections.requests, /7:00 AM to 5:00 PM/);
  assert.match(sections.changes, /do not introduce an automatic charge, penalty, or refund promise/);
  assert.match(sections.smpe, /does not replace a clinician's examination/);
  assert.match(sections.smpe, /one initial patient submission/);
  assert.match(sections.smpe, /Patients do not fill in examination vital signs/);
  assert.match(sections.smpe, /Profile > Account/);
  assert.match(sections.results, /view-only for patients/);
  assert.match(sections.results, /not removed by signing out/);
  assert.doesNotMatch(JSON.stringify(termsAndConditionsNotice), /company\/occupation|Use Medical History|Profile > Staff Support/);
  assert.match(sections.support, /do not wait for this chat/);
  assert.match(sections.support, /neither is required to end a conversation/);
  assert.match(sections.privacy, /built-in staff messaging is covered by these notices/);
  assert.match(sections.content, /not a waiver of clinical responsibilities/);
  assert.ok(termsAndConditionsNotice.sections.find(section => section.id === 'conduct').bullets.length >= 4);
});

test('both notices use the exact privacy branding, body, section and divider styles at narrow phone widths', () => {
  for (const width of [280, 320, 360, 390, 768]) for (const notice of [privacyPolicyNotice, termsAndConditionsNotice]) {
    const f = renderNotice(notice, width);
    assert.equal(f.tree.props.style, styles.privacyPolicyPage);
    assert.ok(f.nodes.some(node => node.type === 'View' && node.props.style === styles.privacyBrandRow));
    assert.ok(f.nodes.some(node => node.type === 'View' && node.props.style === styles.privacyPolicyRule));
    const title = f.nodes.find(node => node.type === 'Text' && node.props.style === styles.privacyPolicyTitle);
    assert.equal(text(title), notice.brandTitle);
    assert.equal(title.props.accessibilityRole, 'header');
    assert.equal(flattened(title.props.style).flex, 1);
    assert.equal(flattened(title.props.style).minWidth, 0);
    assert.equal(flattened(title.props.style).fontSize, 20);
    assert.equal(flattened(title.props.style).lineHeight, 28);
    assert.equal(flattened(title.props.style).textTransform, 'uppercase');
    assert.equal(flattened(title.props.style).fontFamily, typography.medicalPageTitle.fontFamily);
    assert.equal(f.nodes.filter(node => node.type === 'Text' && node.props.style === styles.privacySectionBody).length, notice.sections.length);
    assert.equal(f.nodes.filter(node => node.type === 'Text' && node.props.style === styles.privacySectionHeading).length, notice.sections.length);
    assert.ok(text(f.tree).includes(`Last updated: ${LEGAL_NOTICES_UPDATED}`));
    assert.doesNotMatch(text(f.tree), /September 25, 2026/);
    assert.equal(styles.privacyPolicyFixedHeader.minHeight, 70);
    assert.equal(styles.patientSectionHeader.borderBottomWidth, 1);
    assert.equal(styles.patientSectionHeader.borderTopWidth, undefined);
  }
  const f = renderNotice(privacyPolicyNotice);
  assert.equal(f.context.privacy().props.notice, privacyPolicyNotice);
  assert.equal(f.context.terms().props.notice, termsAndConditionsNotice);
});

test('contact and source links do nothing on render, open only their static URL on tap, and handle unavailable apps', async () => {
  const f = renderNotice(privacyPolicyNotice);
  assert.deepEqual(f.opened, []);
  const links = f.nodes.filter(node => node.type === 'Pressable');
  assert.equal(links.length, 4);
  assert.ok(links.every(node => node.props.accessibilityRole === 'link'));
  assert.ok(styles.legalNoticeLink.minHeight >= 44);
  links.find(node => node.props.accessibilityLabel === 'Email Alphastar Clinic').props.onPress();
  await Promise.resolve();
  assert.deepEqual(f.opened, ['mailto:info@alphastarlabclinic.com']);
  assert.deepEqual(f.alerts, []);
  const failed = renderNotice(termsAndConditionsNotice, 320, true);
  failed.nodes.find(node => node.type === 'Pressable').props.onPress();
  await Promise.resolve(); await Promise.resolve();
  assert.equal(failed.alerts.length, 1);
  assert.match(failed.alerts[0][1], /Chat With Us > Talk to Staff Support/);
});

test('Profile Privacy group includes a separated Terms and Conditions row that opens its own page', () => {
  const row = find(node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === 'MenuRow' && node.getText(ast).includes('text="Terms and Conditions"'));
  assert.ok(row);
  const calls = [], context = { onOpen: page => calls.push(page) };
  const callback = row.attributes.properties.find(attribute => attribute.name?.getText(ast) === 'onPress').initializer.expression;
  vm.runInNewContext(compile(`(${callback.getText(ast)})();`), context);
  assert.deepEqual(calls, ['termsAndConditions']);
  const privacyRow = find(node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === 'MenuRow' && node.getText(ast).includes('text="Privacy Policy"'));
  assert.ok(privacyRow.attributes.properties.some(attribute => attribute.name?.getText(ast) === 'divider'));
});

test('both legal pages use the fixed header and return to their originating chat or Profile', () => {
  const header = find(node => ts.isJsxElement(node) && node.openingElement.tagName.getText(ast) === 'View' && node.openingElement.getText(ast).includes('styles.privacyPolicyFixedHeader'));
  assert.ok(header);
  for (const screen of ['termsAndConditions', 'privacyPolicy']) for (const fromChat of [true, false]) {
    const calls = [], context = { React, exports: {}, screen, viewportWidth: 280, styles, View: 'View', Text: 'Text', Pressable: 'Pressable', AppIcon: 'AppIcon',
      assistantPrivacyReturn: fromChat ? { patientId: 'test' } : null, previousScreenRef: { current: 'records' }, openScreen: page => calls.push(page), returnFromPrivacyPolicy: () => calls.push('privacy-return'),
    };
    const tree = vm.runInNewContext(compile(`(${header.getText(ast)})`), context), button = nodes(tree).find(node => node.type === 'Pressable');
    button.props.onPress();
    assert.deepEqual(calls, [screen === 'termsAndConditions' && !fromChat ? 'profile' : 'privacy-return']);
    assert.equal(button.props.accessibilityLabel, fromChat ? 'Back to Chat With Us' : screen === 'termsAndConditions' ? 'Back to Profile' : 'Back to Medical Form');
    assert.ok(text(tree).includes(screen === 'termsAndConditions' ? 'Terms and Conditions' : 'Privacy Policy'));
    assert.ok(flattened(tree.props.style).minHeight >= 70);
  }
});

test('Android Back handles both legal pages and removes its listener when leaving', () => {
  const effect = all(node => ts.isCallExpression(node) && node.expression.getText(ast) === 'useEffect').find(node =>
    node.arguments[0].getText(ast).includes('screen !== "privacyPolicy" && screen !== "termsAndConditions"'));
  assert.ok(effect);
  for (const screen of ['termsAndConditions', 'privacyPolicy', 'dashboard']) {
    const calls = []; let callback, removed = false;
    const cleanup = vm.runInNewContext(compile(`(${effect.arguments[0].getText(ast)})();`), {
      screen, BackHandler: { addEventListener(event, cb) { assert.equal(event, 'hardwareBackPress'); callback = cb; return { remove: () => { removed = true; } }; } },
      assistantPrivacyReturnRef: { current: null }, session: { uid: 'test' },
      openScreen: page => calls.push(page), returnFromPrivacyPolicy: () => calls.push('privacy-return'),
    });
    if (screen === 'dashboard') { assert.equal(callback, undefined); continue; }
    assert.equal(callback(), true);
    assert.deepEqual(calls, [screen === 'termsAndConditions' ? 'profile' : 'privacy-return']);
    cleanup(); assert.equal(removed, true);
  }
});

test('legal navigation restores both pages without storing notice acceptance or patient answers', () => {
  for (const screen of ['termsAndConditions', 'privacyPolicy']) {
    const nav = patientNavigation({ screen, previousScreen: 'profile', accepted: true, medicalAnswers: 'private', password: 'private' });
    assert.equal(nav.screen, screen);
    assert.equal(nav.previousScreen, 'profile');
    assert.doesNotMatch(JSON.stringify(nav), /accepted|private|medicalAnswers|password/);
  }
  assert.match(source, /screen === "termsAndConditions" && <TermsAndConditions \/>/);
  assert.match(source, /screen !== "privacyPolicy" && screen !== "termsAndConditions" && screen !== "chat"/);
  assert.match(source, /screen === "termsAndConditions" \? "terms-and-conditions"/);
});

test('Android Back from Terms opened in chat restores the matching patient conversation', () => {
  const effect = all(node => ts.isCallExpression(node) && node.expression.getText(ast) === 'useEffect').find(node => node.arguments[0].getText(ast).includes('screen !== "privacyPolicy" && screen !== "termsAndConditions"'));
  let callback; const calls = [];
  vm.runInNewContext(compile(`(${effect.arguments[0].getText(ast)})();`), {
    screen: 'termsAndConditions', session: { uid: 'test' }, assistantPrivacyReturnRef: { current: { patientId: 'test' } },
    BackHandler: { addEventListener(_event, cb) { callback = cb; return { remove() {} }; } },
    openScreen: page => calls.push(page), returnFromPrivacyPolicy: () => calls.push('chat-return'),
  });
  assert.equal(callback(), true); assert.deepEqual(calls, ['chat-return']);
});
