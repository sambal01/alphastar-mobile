const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

const source = fs.readFileSync(path.join(__dirname, '../src/App.tsx'), 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const assistantModule = { exports: {} };
vm.runInNewContext(ts.transpileModule(
  fs.readFileSync(path.join(__dirname, '../src/lib/clinicAssistant.ts'), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText, { exports: assistantModule.exports, module: assistantModule });

function findNodes(predicate, node = ast) {
  const found = predicate(node) ? [node] : [];
  ts.forEachChild(node, child => { found.push(...findNodes(predicate, child)); });
  return found;
}

function declaration(name) {
  const found = findNodes(node =>
    (ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node)) && node.name?.getText(ast) === name,
  )[0];
  assert.ok(found, `Missing source declaration: ${name}`);
  return ts.isVariableDeclaration(found) ? `const ${found.getText(ast)};` : found.getText(ast);
}

function evaluate(code, context) {
  const compiled = ts.transpileModule(code, {
    compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return vm.runInNewContext(compiled, context);
}

const plain = value => JSON.parse(JSON.stringify(value));
const nodes = element => !element || typeof element !== 'object'
  ? [] : [element, ...React.Children.toArray(element.props?.children).flatMap(nodes)];

function conversation() {
  return {
    assistantLanguage: 'taglish',
    bookingDraft: {
      contactNumber: '09123456789', email: 'patient@example.test', fullName: 'Test Patient',
      preferredDate: '2026-10-01', serviceName: 'CBC', timeSlot: '08:00',
    },
    bookingStep: 'preferredDate',
    composerText: 'My unfinished question',
    latestAppointment: 'appointment:pending:2026-10-01:',
    lastQueueSummary: 'No active queue entry is currently available in your account. Your queue number will appear after clinic check-in.',
    lastStatusTopic: 'queue',
    messages: [
      { id: 'welcome', role: 'assistant', text: 'Welcome back', createdAt: 1,
        actions: [{ id: 'privacy-policy', kind: 'quick', label: 'Privacy Policy' }] },
      { id: 'question', role: 'patient', text: 'Can I book a CBC?', createdAt: 2 },
      { id: 'reply', role: 'assistant', text: 'Which date works for you?', createdAt: 3 },
    ],
    pendingHandoffSummary: 'Patient asked about a CBC appointment.',
    welcomeTopicsReady: true,
  };
}

// Run the real Chat component with deterministic hooks and timers, without a native renderer.
function chatHarness(initialConversation, { today = '2026-09-25', appointments = [], hasSubmittedSmpe = false } = {}) {
  const slots = [];
  const timers = new Map();
  const intervals = new Map();
  const appStateListeners = new Set();
  const openedUrls = [];
  const openedAppPages = [];
  const alerts = [];
  const clipboardCopies = [];
  let autoSavedConversation;
  let bookingOpens = 0;
  let bookingSubmissions = 0;
  let supportOpens = 0;
  const supportArguments = [];
  let cursor = 0;
  let timerId = 0;
  let dirty = false;
  let pendingEffects = [];
  let savedConversation;
  let savedLegalPage;
  let mainMenusShown = 0;
  const context = {
    ...require('./helpers/chat-presentation.cjs'),
    ...require('./helpers/chat-feedback.cjs'),
    React,
    ...assistantModule.exports,
    formatDate: value => value,
    labelStatus: value => value,
    useState(initial) {
      const index = cursor++;
      if (!slots[index]) slots[index] = { value: typeof initial === 'function' ? initial() : initial };
      return [slots[index].value, next => {
        const value = typeof next === 'function' ? next(slots[index].value) : next;
        if (!Object.is(value, slots[index].value)) dirty = true;
        slots[index].value = value;
      }];
    },
    useRef(initial) {
      const index = cursor++;
      if (!slots[index]) slots[index] = { current: initial };
      return slots[index];
    },
    useEffect(effect, dependencies) {
      const index = cursor++;
      const previous = slots[index];
      if (previous && dependencies?.every((value, i) => Object.is(value, previous.dependencies?.[i]))) return;
      pendingEffects.push(() => {
        previous?.cleanup?.();
        slots[index] = { dependencies, cleanup: effect() };
      });
    },
    setTimeout(callback, delay) { const id = ++timerId; timers.set(id, { callback, delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
    setInterval(callback, delay) { const id = ++timerId; intervals.set(id, { callback, delay }); return id; },
    clearInterval(id) { intervals.delete(id); },
    AppState: { currentState: 'active', addEventListener(_event, listener) {
      appStateListeners.add(listener); return { remove: () => appStateListeners.delete(listener) };
    } },
    clinicDate: () => today,
    Linking: { async openURL(url) { openedUrls.push(url); } },
    Alert: { alert(...args) { alerts.push(args); } },
    blankSupportMessage: () => ({ topic: '', comments: '', reviewed: false }),
    Keyboard: { dismiss() {} },
    SupportMessageForm: 'SupportMessageForm', Clipboard: { async setStringAsync(value) { clipboardCopies.push(value); } },
    KeyboardAvoidingView: 'KeyboardAvoidingView', View: 'View', Text: 'Text',
    ScrollView: 'ScrollView', TextInput: 'TextInput', Pressable: 'Pressable',
    LoadingLine: 'LoadingLine', ActivityIndicator: 'ActivityIndicator', AssistantBubble: 'AssistantBubble',
    TypingIndicator: 'TypingIndicator', AppIcon: 'AppIcon', ChatTranslationIcon: 'ChatTranslationIcon',
    Platform: { OS: 'android' }, styles: new Proxy({}, { get: () => ({}) }), tawkHeaderHeight: 56,
  };
  evaluate([
    'patientBookingServices', 'services', 'assistantQuickActions', 'assistantAboutActions', 'assistantAppActions', 'blankAssistantBookingDraft', 'assistantMessageId',
    'makeAssistantMessage', 'replyForLanguage', 'detectAssistantLanguage',
    'isUrgentMedicalConcern', 'isMedicalAdviceRequest', 'summarizeAppointmentForAssistant', 'Chat',
  ].map(declaration).join('\n') + '\nglobalThis.Chat = Chat; globalThis.clinicServices = services;', context);
  const props = {
    appointments, chatHeight: 500, hasSubmittedSmpe, initialConversation,
    patientName: 'Test Patient', patientEmail: 'patient@example.test', patientPhone: '09123456789',
    onBack() {}, onOpenHumanSupport(...args) { supportOpens++; supportArguments.push(args); }, onRefreshAppointments: async () => {},
    onOpenAppPage(page) { openedAppPages.push(page); },
    onOpenBooking() { bookingOpens++; },
    onSubmitAppointment: async () => { bookingSubmissions++; }, onOpenPrivacyPolicy: (value, page) => { savedConversation = value; savedLegalPage = page; },
    onConversationChange: value => { autoSavedConversation = value; },
    onMainMenuShown() { mainMenusShown++; props.mainMenuRequest = false; },
  };
  function render() {
    for (let attempt = 0; attempt < 10; attempt++) {
      dirty = false;
      cursor = 0;
      const tree = context.Chat(props);
      const effects = pendingEffects;
      pendingEffects = [];
      effects.forEach(effect => effect());
      if (!dirty) return nodes(tree);
    }
    assert.fail('Chat did not settle after effects');
  }
  return {
    render,
    requestMainMenu() { props.mainMenuRequest = true; render(); },
    requestStaffSupport() { props.mainMenuRequest = 'staff'; render(); },
    mainMenusShown: () => mainMenusShown,
    savedConversation: () => savedConversation,
    savedLegalPage: () => savedLegalPage,
    messages: () => render().filter(node => node.type === 'AssistantBubble').map(node => node.props.message),
    ensureReady() { render(); this.runReplies(context.CHAT_INTRO_DELAY_MS); },
    setComposer(text) { this.ensureReady(); render().find(node => node.type === 'TextInput').props.onChangeText(text); },
    send(text) {
      this.setComposer(text);
      render().find(node => ['Send message', 'Ipadala ang mensahe'].includes(node.props?.accessibilityLabel)).props.onPress();
    },
    action(action, sourceMessageId) { this.ensureReady(); render().find(node => node.type === 'AssistantBubble').props.onActionPress(action, sourceMessageId); },
    toggleLanguage() { render().find(node => ['Switch chat to Tagalog', 'Gawing English ang chat'].includes(node.props?.accessibilityLabel)).props.onPress(); },
    feedback(id, vote) { render().find(node => node.type === 'AssistantBubble').props.onFeedback(id, vote); },
    displayedMessages() { return render().filter(node => node.type === 'AssistantBubble').map(node => ({ ...node.props, text: context.assistantMessageText(node.props.message, node.props.language) })); },
    snapshot() {
      this.action({ id: 'open-privacy-policy', kind: 'quick', label: 'View Privacy Policy' });
      return savedConversation;
    },
    runReplies(delay) {
      for (const [id, timer] of [...timers]) {
        if (delay === undefined ? ![420, 1500].includes(timer.delay) : timer.delay !== delay) continue;
        timers.delete(id);
        timer.callback();
      }
    },
    unmount() { slots.forEach(slot => slot?.cleanup?.()); },
    services: context.clinicServices,
    openedUrls,
    openedAppPages,
    alerts,
    bookingOpens: () => bookingOpens,
    bookingSubmissions: () => bookingSubmissions,
    supportOpens: () => supportOpens,
    supportArguments,
    clipboardCopies, autoSavedConversation: () => { render(); return autoSavedConversation; },
    timers,
    intervals,
    appStateListeners,
  };
}

function navigationHarness(screen = 'dashboard') {
  let pendingState = {};
  const context = {
    screen, session: { uid: 'patient-1' }, tawkBubbleOpen: screen !== 'chat',
    humanSupportBackRequestRef: { current: null },
    humanSupportOriginRef: { current: 'assistant' },
    tawkPromptVisible: true, humanSupportBubbleOpen: true, keyboardDismissals: 0,
    rescheduleTarget: null,
    appointmentForm: { date: '2026-10-01', notes: 'Keep this draft', serviceName: 'CBC', time: '08:00' },
    clinicDate: () => '2026-09-25',
    assistantPrivacyReturnRef: { current: null }, previousScreenRef: { current: 'dashboard' },
    assistantMedicalRecordReturnRef: { current: null }, assistantConversationResumeRef: { current: null },
    medicalHistoryReturnRef: { current: null }, medicalHistoryRecordIdRef: { current: null },
    recordsLeaveRequestRef: { current: null },
    scheduleNotificationReturnRef: { current: null },
    recordsStepRef: { current: 0 }, bookingStepRef: { current: 0 },
    Keyboard: { dismiss() { context.keyboardDismissals++; } },
    tawkBubbleProgress: { stopAnimation() {}, setValue() {} },
    Animated: { spring: () => ({ start() {} }) },
    setRecordsFormOpen() {}, setSavedRecordOpenRequest() {}, setScheduleHistoryOpen() {},
    setProfileDetailsOpen() {}, setOpenLatestRecordForEdit() {},
    openMedicalHistory() { pendingState.screen = 'medical-history'; },
    setRecordsResumeStep() {}, setBookingResumeStep() {},
    setTawkPromptVisible(value) { pendingState.tawkPromptVisible = value; },
    setTawkBubbleOpen(value) { pendingState.tawkBubbleOpen = value; },
    setHumanSupportBubbleOpen(value) { pendingState.humanSupportBubbleOpen = value; },
    setStaffChatMenuFor(value) { pendingState.staffChatMenuFor = value; },
    setStaffChatReturnTo(value) { pendingState.staffChatReturnTo = value; },
    setRescheduleTarget(value) { pendingState.rescheduleTarget = value; },
    setAppointmentForm(value) { pendingState.appointmentForm = typeof value === 'function' ? value(context.appointmentForm) : value; },
    setScreen(value) { pendingState.screen = value; },
  };
  evaluate([
    'openScreen', 'openTawkAssistant', 'showTawkAssistant',
    'openAssistantPrivacyPolicy', 'returnFromPrivacyPolicy', 'openAssistantPage', 'openAssistantBooking',
    'closeHumanSupport', 'dismissHumanSupport', 'returnToAssistantMenu',
  ].map(declaration).join('\n'), context);
  return {
    context,
    call(name, ...args) {
      // React state setters do not change the calling render's captured screen.
      pendingState = {};
      context[name](...args);
      Object.assign(context, pendingState);
    },
    invoke(callback, ...args) {
      pendingState = {};
      callback(...args);
      Object.assign(context, pendingState);
    },
    chatInitialConversations() {
      const inputs = findNodes(node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === 'SavedChat')
        .map(node => node.attributes.properties.find(attribute => attribute.name?.getText(ast) === 'initialConversation'));
      return inputs.map(input => {
        assert.ok(input, 'Every Chat presentation needs its resume state');
        return evaluate(`(() => { ${declaration('assistantPrivacyReturn')}\nreturn (${input.initializer.expression.getText(ast)}); })();`, context);
      });
    },
    chatBookingCallbacks() {
      return findNodes(node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === 'SavedChat')
        .map(node => {
          const input = node.attributes.properties.find(attribute => attribute.name?.getText(ast) === 'onOpenBooking');
          assert.ok(input, 'Every Chat presentation needs its booking navigation callback');
          return evaluate(`(${input.initializer.expression.getText(ast)});`, context);
        });
    },
    chatAppPageCallbacks() {
      return findNodes(node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === 'SavedChat')
        .map(node => {
          const input = node.attributes.properties.find(attribute => attribute.name?.getText(ast) === 'onOpenAppPage');
          assert.ok(input, 'Every Chat presentation needs its app-page navigation callback');
          return evaluate(`(${input.initializer.expression.getText(ast)});`, context);
        });
    },
  };
}

test('Privacy topic replies inside chat without opening the policy or clearing the current draft', () => {
  const original = conversation();
  const chat = chatHarness(original);
  chat.action({ id: 'privacy-policy', kind: 'quick', label: 'Privacy Policy' });
  assert.equal(chat.savedConversation(), undefined);
  assert.equal(chat.messages().at(-1).role, 'patient');
  assert.equal(chat.messages().at(-1).text, 'Privacy ng Datos');
  assert.equal(chat.render().some(node => node.type === 'TypingIndicator'), true);
  assert.equal(chat.render().find(node => node.type === 'TextInput').props.value, original.composerText);

  chat.runReplies();
  const reply = chat.messages().at(-1);
  assert.equal(chat.savedConversation(), undefined);
  assert.equal(reply.role, 'assistant');
  assert.ok(reply.text.length > 60, 'Privacy topic should provide an explanation');
  assert.ok(reply.actions.some(action => action.id === 'open-privacy-policy' && action.label === 'View Privacy Policy'));
  assert.ok(reply.actions.some(action => action.kind === 'staff'));
  assert.equal(chat.render().some(node => node.type === 'TypingIndicator'), false);

  const saved = chat.snapshot();
  assert.deepEqual(plain(saved.bookingDraft), original.bookingDraft);
  assert.equal(saved.bookingStep, original.bookingStep);
  assert.equal(saved.composerText, original.composerText);
  assert.equal(saved.assistantLanguage, original.assistantLanguage);
  chat.unmount();
});

test('View Privacy Policy opens the page with the privacy reply preserved for return', () => {
  const chat = chatHarness(conversation());
  chat.action({ id: 'privacy-policy', kind: 'quick', label: 'Privacy Policy' });
  chat.runReplies();
  const beforeOpening = plain(chat.messages());
  const viewAction = chat.messages().at(-1).actions.find(action => action.id === 'open-privacy-policy');
  assert.ok(viewAction);
  chat.action(viewAction);
  const saved = chat.savedConversation();
  assert.ok(saved);
  assert.deepEqual(plain(saved.messages), beforeOpening);
  chat.unmount();

  const resumed = chatHarness(saved);
  assert.deepEqual(plain(resumed.messages()), beforeOpening);
  resumed.unmount();
});

test('Privacy saves and restores the conversation, draft and booking progress', () => {
  const original = conversation();
  const chat = chatHarness(original);
  assert.deepEqual(plain(chat.messages()), original.messages);
  assert.equal(chat.render().find(node => node.type === 'TextInput').props.value, original.composerText);
  chat.setComposer('Updated question before opening Privacy');
  const saved = chat.snapshot();
  assert.deepEqual(plain(saved), { ...original, composerText: 'Updated question before opening Privacy', pendingHandoffSummary: '' });
  chat.unmount();

  const resumed = chatHarness(saved);
  assert.deepEqual(plain(resumed.snapshot()), plain(saved));
  assert.equal(resumed.render().some(node => node.props?.accessibilityLabel === 'Loading clinic topics'), false);
  resumed.unmount();
});

test('Privacy retains a pending assistant reply when navigation precedes its typing timer', () => {
  const chat = chatHarness(conversation());
  chat.action({ id: 'hours', kind: 'quick', label: 'Clinic Schedule' });
  assert.equal(chat.render().some(node => node.type === 'TypingIndicator'), true);
  assert.equal(chat.messages().some(message => /regular clinic schedule/.test(message.localizedCopy?.english || message.text)), false);

  const saved = chat.snapshot();
  const pending = saved.messages.filter(message => /regular clinic schedule/.test(message.localizedCopy?.english || message.text));
  assert.equal(pending.length, 1);
  chat.unmount();
  assert.equal(chat.timers.size, 0);
  const resumed = chatHarness(saved);
  assert.equal(resumed.messages().filter(message => message.id === pending[0].id).length, 1);
  assert.equal(resumed.render().some(node => node.type === 'TypingIndicator'), false);
  resumed.unmount();
});

test('a completed assistant reply is saved once, without a duplicate pending reply', () => {
  const chat = chatHarness(conversation());
  chat.action({ id: 'hours', kind: 'quick', label: 'Clinic Schedule' });
  chat.runReplies();
  assert.equal(chat.snapshot().messages.filter(message => /regular clinic schedule/.test(message.localizedCopy?.english || message.text)).length, 1);
  chat.unmount();
});

test('Back restores bubble chat above its original page, with the latest snapshot on repeated visits', () => {
  const nav = navigationHarness('profile');
  const first = conversation();
  nav.call('openAssistantPrivacyPolicy', first);
  assert.equal(nav.context.screen, 'privacyPolicy');
  assert.equal(nav.context.tawkBubbleOpen, false);
  nav.call('returnFromPrivacyPolicy');
  assert.equal(nav.context.screen, 'profile');
  assert.equal(nav.context.tawkBubbleOpen, true);
  assert.ok(nav.chatInitialConversations().every(saved => saved === first));

  const resumed = chatHarness(first);
  resumed.setComposer('Changed after the first return');
  const latest = resumed.snapshot();
  nav.call('openAssistantPrivacyPolicy', latest);
  nav.call('returnFromPrivacyPolicy');
  assert.ok(nav.chatInitialConversations().every(saved => saved === latest));
  assert.equal(nav.context.assistantPrivacyReturnRef.current.conversation.composerText, 'Changed after the first return');
  resumed.unmount();
});

test('Back restores full screen chat without opening the bubble', () => {
  const nav = navigationHarness('chat');
  const saved = conversation();
  nav.call('openAssistantPrivacyPolicy', saved);
  nav.call('returnFromPrivacyPolicy');
  assert.equal(nav.context.screen, 'chat');
  assert.equal(nav.context.tawkBubbleOpen, false);
  assert.ok(nav.chatInitialConversations().every(value => value === saved));
});

test('Profile Privacy navigation resets the chat return destination', () => {
  const nav = navigationHarness('profile');
  nav.call('openAssistantPrivacyPolicy', conversation());
  nav.call('returnFromPrivacyPolicy');
  nav.context.tawkBubbleOpen = false;
  nav.call('openScreen', 'privacyPolicy');
  assert.equal(nav.context.assistantPrivacyReturnRef.current, null);
  nav.call('returnFromPrivacyPolicy');
  assert.equal(nav.context.screen, 'profile');
  assert.equal(nav.context.tawkBubbleOpen, false);
});

test('a different patient cannot restore another patient conversation', () => {
  const nav = navigationHarness();
  nav.call('openAssistantPrivacyPolicy', conversation());
  nav.context.session = { uid: 'patient-2' };
  assert.ok(nav.chatInitialConversations().every(saved => saved === undefined));
  nav.call('returnFromPrivacyPolicy');
  assert.equal(nav.context.screen, 'profile');
  assert.equal(nav.context.tawkBubbleOpen, false);
});

test('opening chat normally discards a saved Privacy conversation', () => {
  const nav = navigationHarness();
  nav.call('openAssistantPrivacyPolicy', conversation());
  nav.call('returnFromPrivacyPolicy');
  nav.context.tawkBubbleOpen = false;
  nav.call('openTawkAssistant');
  assert.equal(nav.context.assistantPrivacyReturnRef.current, null);
  assert.equal(nav.context.tawkBubbleOpen, true);
  assert.ok(nav.chatInitialConversations().every(saved => saved === undefined));
});

test('the main menu appears after the one-second opening intro', () => {
  const chat = chatHarness();
  assert.equal(chat.render().some(node => node.type === 'LoadingLine' && /Help Bot/.test(node.props.label)), true);
  assert.equal(chat.messages().length, 0);
  assert.equal(chat.render().some(node => node.type === 'TextInput'), false, 'Composer is hidden during the intro');
  assert.equal([...chat.timers.values()].filter(timer => timer.delay === 1000).length, 1);
  chat.runReplies(1000);
  assert.equal(chat.render().some(node => node.type === 'LoadingLine'), false);
  assert.equal(chat.snapshot().welcomeTopicsReady, true);
  const menu = chat.messages()[0].actions;
  assert.deepEqual(plain(menu.map(({ id, label }) => ({ id, label }))), [
    { id: 'about', label: 'About Alphastar' },
    { id: 'app', label: 'About the App' },
    { id: 'privacy-policy', label: 'Privacy Policy' },
    { id: 'terms-and-conditions', label: 'Terms and Conditions' },
    { id: 'security-help', label: 'Security Settings' },
    { id: 'staff', label: 'Talk to Staff Support' },
  ]);
  assert.equal(menu.find(action => action.id === 'staff').kind, 'staff');
  chat.action(menu.find(action => action.id === 'about'));
  chat.runReplies();
  const reply = chat.messages().at(-1);
  assert.equal(reply.role, 'assistant');
  assert.ok(reply.text.trim().length > 20);
  assert.deepEqual(plain(reply.actions.map(({ id, label }) => ({ id, label }))), [
    { id: 'hours', label: 'Clinic Schedule' },
    { id: 'services', label: 'All Services Offered' },
    { id: 'clinic-website', label: 'Visit Clinic Website' },
    { id: 'parking', label: 'Vehicle Parking' },
    { id: 'license', label: 'Is Alphastar Licensed?' },
    { id: 'main-menu', label: 'Back to Main Menu' },
  ]);
  chat.unmount();
});

test('saved menus move the clinic shortcuts into About Alphastar when reopened', () => {
  const action = id => ({ id, kind: 'quick', label: id });
  const chat = chatHarness({
    ...conversation(),
    messages: [
      { id: 'main', role: 'assistant', text: 'Welcome', createdAt: 1,
        actions: ['about', 'services', 'app', 'clinic-website'].map(action) },
      { id: 'about', role: 'assistant', text: 'About Alphastar', createdAt: 2,
        actions: ['hours', 'services', 'parking', 'license', 'main-menu'].map(action) },
    ],
  });
  const [main, about] = chat.messages();
  for (const id of ['services', 'clinic-website']) {
    assert.ok(!main.actions.some(action => action.id === id));
    assert.ok(about.actions.some(action => action.id === id));
  }
  chat.unmount();
});

test('About the App offers home service and records guides and a return to the main menu', () => {
  const chat = chatHarness({ ...conversation(), assistantLanguage: 'english' });
  chat.action({ id: 'app', kind: 'quick', label: 'About the App' });
  chat.runReplies();
  const reply = chat.messages().at(-1);
  assert.equal(reply.role, 'assistant');
  assert.ok(reply.text.trim().length > 20);
  assert.deepEqual(plain(reply.actions.map(({ id, label }) => ({ id, label }))), [
    { id: 'how-to-book', label: 'About Home Services' },
    { id: 'about-records', label: 'About Medical Records' },
    { id: 'security-help', label: 'Security Settings' },
    { id: 'main-menu', label: 'Back to Main Menu' },
  ]);
  chat.unmount();
});

const appGuides = [
  { id: 'how-to-book', route: 'book', routeLabel: 'Go to Book Appointment', topic: /book an appointment/i },
  { id: 'about-records', route: 'open-records', routeLabel: 'Go to Medical Records', topic: /medical records/i },
  { id: 'about-queue', route: 'open-queue', routeLabel: 'Go to Queue', topic: /queue/i },
];

test('each app guide explains its topic and offers its page, support and the app menu', () => {
  const chat = chatHarness({ ...conversation(), assistantLanguage: 'english' });
  for (const { id, route, routeLabel, topic } of appGuides) {
    chat.action({ id, kind: 'quick', label: id });
    chat.runReplies();
    const reply = chat.messages().at(-1);
    assert.equal(reply.role, 'assistant');
    assert.ok(reply.text.trim().length > 40, `${id} should explain the topic`);
    assert.match(reply.text, topic);
    assert.deepEqual(plain(reply.actions.map(({ id, label, kind }) => ({ id, label, kind }))), [
      { id: route, label: routeLabel, kind: 'quick' },
      { id: 'staff', label: 'Ask Staff Support', kind: 'staff' },
      { id: 'app', label: 'Back to About the App', kind: 'quick' },
    ]);
  }
  chat.unmount();
});

test('app guide direct actions open booking, medical records and queue', () => {
  const chat = chatHarness({ ...conversation(), assistantLanguage: 'english' });
  for (const { id, route } of appGuides) {
    chat.action({ id, kind: 'quick', label: id });
    chat.runReplies();
    const action = chat.messages().at(-1).actions.find(action => action.id === route);
    assert.ok(action, `${id} needs a direct page action`);
    chat.action(action);
  }
  assert.equal(chat.bookingOpens(), 1);
  assert.deepEqual(chat.openedAppPages, ['records', 'queue']);
  chat.unmount();
});

test('both Chat presentations pass through app-page navigation', () => {
  const nav = navigationHarness('chat');
  const callbacks = nav.chatAppPageCallbacks();
  assert.equal(callbacks.length, 2);
  for (const callback of callbacks) {
    nav.invoke(callback, 'records');
    assert.equal(nav.context.screen, 'records');
    nav.invoke(callback, 'queue');
    assert.equal(nav.context.screen, 'queue');
  }
});

test('About topics provide schedule, all services, parking, home service and scoped license information', () => {
  const chat = chatHarness({ ...conversation(), assistantLanguage: 'english' });
  const replyTo = id => {
    chat.action({ id, kind: 'quick', label: id });
    chat.runReplies();
    const reply = chat.messages().at(-1);
    assert.equal(reply.role, 'assistant');
    assert.ok(reply.text.trim().length > 40, `${id} should explain the topic`);
    const back = id === 'services' || id === 'home-service' ? 'main-menu' : 'about';
    assert.ok(reply.actions.some(action => action.id === back), `${id} needs a way back`);
    return reply;
  };
  assert.match(replyTo('hours').text, /Monday.*Saturday/i);
  const serviceReply = replyTo('services');
  for (const service of assistantModule.exports.publishedClinicServices) assert.ok(serviceReply.text.includes(service), `Missing service: ${service}`);
  const parking = replyTo('parking').text;
  assert.match(parking, /no car parking|no parking (?:space )?for cars|does not (?:have|offer).*car parking/i);
  assert.match(parking, /1\s*[-–]\s*3.*motorcycle|one to three.*motorcycle/i);
  const home = replyTo('home-service').text;
  assert.match(home, /contact staff support/i);
  const license = replyTo('license').text;
  assert.match(license, /X[- ]?ray/i);
  assert.match(license, /(?:December|Dec\.?)[ ]+18,?[ ]+2021|18[ ]+(?:December|Dec\.?)[ ]+2021|2021-12-18/i);
  assert.match(license, /(?:December|Dec\.?)[ ]+17,?[ ]+2026|17[ ]+(?:December|Dec\.?)[ ]+2026|2026-12-17/i);
  assert.match(license, /posted|website|published/i);
  chat.unmount();
});

test('license information warns when the posted X-ray validity period has expired', () => {
  const chat = chatHarness({ ...conversation(), assistantLanguage: 'english' }, { today: '2026-12-18' });
  chat.action({ id: 'license', kind: 'quick', label: 'Is Alphastar Licensed?' });
  chat.runReplies();
  const reply = chat.messages().at(-1);
  assert.match(reply.text, /expired|has passed|period has ended|past (?:its |the )?validity/i);
  assert.match(reply.text, /staff|confirm|renew/i);
  chat.unmount();
});

test('Chat links open the official clinic website, published services, and license page', () => {
  const chat = chatHarness({ ...conversation(), assistantLanguage: 'english' });
  chat.action({ id: 'about', kind: 'quick', label: 'About Alphastar' });
  chat.runReplies();
  const about = chat.messages().at(-1).actions;
  chat.action(about.find(action => action.id === 'clinic-website'));
  chat.action(about.find(action => action.id === 'services'));
  chat.runReplies();
  const services = chat.messages().at(-1).text;
  for (const title of assistantModule.exports.publishedClinicServices) assert.ok(services.includes(title), title);
  for (const id of ['clinic-services', 'license-source']) chat.action({ id, kind: 'quick', label: id });
  assert.deepEqual(chat.openedUrls, [
    'https://alphastarkasiglahan.com/',
    'https://alphastarkasiglahan.com/#services',
    'https://alphastarlabclinic.com/2025/07/23/alphastar-doh-fda-licensed-yearly-inspected-xray-rizal/',
  ]);
  assert.deepEqual(chat.alerts, []);
  assert.equal(chat.savedConversation(), undefined);
  chat.unmount();
});

test('Back to About and Back to Main Menu retain the booking draft and composer', () => {
  const original = conversation();
  const chat = chatHarness(original);
  chat.action({ id: 'parking', kind: 'quick', label: 'Vehicle Parking' });
  chat.runReplies();
  chat.action(chat.messages().at(-1).actions.find(action => action.id === 'about'));
  chat.runReplies();
  chat.action(chat.messages().at(-1).actions.find(action => action.id === 'main-menu'));
  chat.runReplies();
  const rootTopics = chat.messages().at(-1).actions;
  assert.ok(rootTopics.some(action => action.id === 'about'));
  assert.ok(rootTopics.some(action => action.id === 'app'));
  assert.ok(rootTopics.some(action => action.id === 'privacy-policy'));
  assert.equal(rootTopics.some(action => action.id === 'hours'), false);
  assert.equal(rootTopics.some(action => action.id === 'services'), false);
  const saved = chat.snapshot();
  assert.deepEqual(plain(saved.bookingDraft), original.bookingDraft);
  assert.equal(saved.bookingStep, original.bookingStep);
  assert.equal(saved.composerText, original.composerText);
  chat.unmount();
});

test('typed booking help answers with booking steps, not an automatic staff handoff', () => {
  const chat = chatHarness();
  chat.send('help me book');
  chat.runReplies();
  const reply = chat.messages().at(-1);
  assert.equal(reply.role, 'assistant');
  assert.match(reply.text, /home service/i);
  assert.match(reply.text, /Profile > Profile details/);
  assert.match(reply.text, /review and submit/i);
  assert.ok(reply.actions.some(action => action.id === 'book'));
  assert.equal(reply.actions.some(action => action.id === 'connect-human'), false);
  assert.equal(chat.bookingOpens(), 0);
  assert.equal(chat.bookingSubmissions(), 0);
  assert.equal(chat.snapshot().lastClinicTopic, 'booking-guide');
  chat.unmount();
});

test('Terms overview and its legal page preserve the conversation and unsent draft', () => {
  const original = { ...conversation(), bookingStep: 'idle', assistantLanguage: 'english' };
  const chat = chatHarness(original);
  chat.action({ id: 'terms-and-conditions', kind: 'quick', label: 'Terms and Conditions' });
  chat.runReplies();
  const reply = chat.messages().at(-1);
  assert.match(reply.text, /Terms and Conditions/);
  assert.ok(reply.actions.some(action => action.id === 'open-privacy-policy'));
  chat.setComposer('Keep this unsent question');
  chat.action(reply.actions.find(action => action.id === 'open-terms-and-conditions'));
  assert.equal(chat.savedLegalPage(), 'termsAndConditions');
  assert.equal(chat.savedConversation().composerText, 'Keep this unsent question');
  assert.deepEqual(plain(chat.savedConversation().bookingDraft), original.bookingDraft);
  for (const screen of ['chat', 'dashboard']) {
    const nav = navigationHarness(screen);
    nav.call('openAssistantPrivacyPolicy', chat.savedConversation(), 'termsAndConditions');
    assert.equal(nav.context.screen, 'termsAndConditions');
    nav.call('returnFromPrivacyPolicy');
    assert.equal(nav.context.screen, screen);
    assert.equal(nav.context.tawkBubbleOpen, screen !== 'chat');
    assert.deepEqual(plain(nav.chatInitialConversations()[0]), plain(chat.savedConversation()));
  }
  chat.unmount();
});

test('existing booking questions use loaded appointments without creating or opening a booking', () => {
  const chat = chatHarness({ ...conversation(), bookingStep: 'idle', assistantLanguage: 'english' }, {
    appointments: [{ id: 'fictional-booking', serviceName: 'Home collection', status: 'pending', scheduledAt: '2099-10-21T01:00:00Z' }],
  });
  for (const question of ['I have book appointment', 'what time?']) {
    chat.send(question); chat.runReplies();
    assert.match(chat.messages().at(-1).text, /Home collection/);
    assert.match(chat.messages().at(-1).text, /Requested schedule:.*9:00 AM/);
    assert.match(chat.messages().at(-1).text, /not confirmed visits/);
  }
  assert.equal(chat.bookingOpens(), 0); assert.equal(chat.bookingSubmissions(), 0);
  assert.deepEqual(chat.openedAppPages, []);
  chat.action({ id: 'open-schedule', kind: 'quick', label: 'Open Appointment Schedule' });
  assert.deepEqual(chat.openedAppPages, ['schedule']);
  chat.unmount();
});

test('SMPE status only reports the known submitted-form presence and opens history on explicit tap', () => {
  for (const hasSubmittedSmpe of [true, false]) {
    const chat = chatHarness({ ...conversation(), bookingStep: 'idle', assistantLanguage: 'english' }, { hasSubmittedSmpe });
    chat.send('Is my medical record approved?'); chat.runReplies();
    assert.match(chat.messages().at(-1).text, hasSubmittedSmpe ? /submitted SMAPE or MAPE form is present/ : /No submitted SMAPE or MAPE form is currently loaded/);
    assert.doesNotMatch(chat.messages().at(-1).text, /your form is approved|you are cleared/i);
    assert.deepEqual(chat.openedAppPages, []);
    chat.action({ id: 'open-medical-history', kind: 'quick', label: 'Open Medical History' });
    assert.deepEqual(chat.openedAppPages, ['medical-history']);
    chat.unmount();
  }
});

test('authenticator follow-ups explain safe recovery, and pasted codes never enter chat or handoff text', () => {
  const chat = chatHarness({ ...conversation(), bookingStep: 'idle', assistantLanguage: 'english' });
  chat.send('Connect Google Authenticator'); chat.runReplies();
  assert.match(chat.messages().at(-1).text, /Scan the QR/);
  chat.send('I did not save the codes'); chat.runReplies();
  assert.match(chat.messages().at(-1).text, /identity-checked account recovery/);
  assert.equal(chat.supportOpens(), 0); assert.deepEqual(chat.openedAppPages, []);
  chat.send('My authenticator code is 123456'); chat.runReplies();
  const messages = chat.messages();
  assert.doesNotMatch(JSON.stringify(messages), /123456/);
  assert.match(messages.at(-2).text, /Private security code removed/);
  assert.match(messages.at(-1).text, /matching verification field/);
  assert.doesNotMatch(source, /function buildTawkHistorySummary/);
  chat.send('I have chest pain and my code is 123456'); chat.runReplies();
  assert.match(chat.messages().at(-1).text, /emergency/i);
  assert.doesNotMatch(JSON.stringify(chat.messages()), /123456/);
  chat.unmount();
});

test('My Schedule prepares a copyable message with its saved booking reference but never sends or changes a booking', () => {
  const chat = chatHarness({ ...conversation(), bookingStep: 'idle', assistantLanguage: 'english' }, {
    appointments: [{ id: 'private-record-key', appointmentNumber: 'APT-TEST-123', serviceName: 'Home collection', status: 'pending', scheduledAt: '2099-10-21T01:00:00Z' }],
  });
  chat.action({ id: 'status', kind: 'quick', label: 'My Schedule' }); chat.runReplies();
  assert.match(chat.messages().at(-1).text, /Reference ID: APT-TEST-123/);
  assert.ok(chat.messages().at(-1).actions.some(action => action.id === 'prepare-schedule'));
  chat.action({ id: 'prepare-schedule', kind: 'quick', label: 'Prepare schedule message' }); chat.runReplies();
  assert.match(chat.messages().at(-1).text, /Prepared message — not sent/);
  assert.match(chat.messages().at(-1).text, /Reference ID: APT-TEST-123/);
  assert.match(chat.messages().at(-1).text, /Requested schedule:.*9:00 AM/);
  assert.doesNotMatch(chat.messages().at(-1).text, /private-record-key|patient@example.test|09123456789/);
  assert.equal(chat.bookingOpens(), 0); assert.equal(chat.bookingSubmissions(), 0); assert.equal(chat.supportOpens(), 0);
  chat.send('Prepare a message about my appointment schedule'); chat.runReplies();
  assert.match(chat.messages().at(-1).text, /Prepared message — not sent/);
  chat.unmount();
});

test('Staff Support never receives the prepared message or a restored legacy handoff transcript', () => {
  const chat = chatHarness({ ...conversation(), bookingStep: 'idle', assistantLanguage: 'english', pendingHandoffSummary: 'PRIVATE old transcript APT-SECRET' });
  chat.action({ id: 'staff', kind: 'staff', label: 'Talk to Staff Support' }); chat.runReplies();
  assert.equal(chat.supportOpens(), 0, 'Support still needs explicit confirmation');
  chat.action({ id: 'connect-human', kind: 'quick', label: 'Connect to Staff Support' }); chat.runReplies(); chat.runReplies(260);
  assert.equal(chat.supportOpens(), 1);
  assert.deepEqual(chat.supportArguments, [[]], 'The app derives patient ID from the signed-in profile, not message contents');
  assert.equal(chat.snapshot().pendingHandoffSummary, '', 'Old transcripts are not carried into new handoffs');
  chat.unmount();
});

test('OTP delivery and forgotten-password questions give safe account guidance', () => {
  for (const question of ['My OTP is not arriving', 'How do I reset my password?', 'I forgot my password']) {
    const chat = chatHarness();
    chat.send(question);
    chat.runReplies();
    const reply = chat.messages().at(-1);
    assert.equal(reply.role, 'assistant');
    assert.match(reply.text, /Forgot password/);
    assert.match(reply.text, /Spam\/Junk/);
    assert.match(reply.text, /Resend/);
    assert.match(reply.text, /Never send your password or OTP/);
    assert.doesNotMatch(reply.text, /^For privacy, I cannot display/);
    assert.equal(chat.snapshot().lastClinicTopic, 'account-help');
    chat.unmount();
  }
});

test('postal code questions explain the editable profile address instead of guessing a ZIP', () => {
  const chat = chatHarness();
  chat.send('How do I change my postal code?');
  chat.runReplies();
  const reply = chat.messages().at(-1);
  assert.match(reply.text, /Profile > Profile details/);
  assert.match(reply.text, /4-digit ZIP/);
  assert.match(reply.text, /house numbers alone do not determine it/);
  assert.match(reply.text, /disabled if nothing changed/);
  assert.equal(chat.snapshot().lastClinicTopic, 'profile-help');
  chat.unmount();
});

test('result turnaround questions and short follow-ups stay about results, not the queue', () => {
  const chat = chatHarness();
  for (const question of ['How long do my results take?', 'how long?']) {
    chat.send(question);
    chat.runReplies();
    const reply = chat.messages().at(-1);
    assert.match(reply.text, /Result release times depend on the test/);
    assert.match(reply.text, /cannot confirm.*result is ready/i);
    assert.doesNotMatch(reply.text, /Your queue|queue entry|Estimated wait/);
    assert.equal(chat.snapshot().lastClinicTopic, 'results');
  }
  chat.unmount();
});

test('a short Sunday follow-up keeps the clinic-hours topic, including after returning from Privacy', () => {
  const chat = chatHarness();
  chat.send('What are the clinic hours?');
  chat.runReplies();
  assert.match(chat.messages().at(-1).text, /Monday.*Saturday/);
  const saved = chat.snapshot();
  assert.equal(saved.lastClinicTopic, 'hours');
  chat.unmount();

  const resumed = chatHarness(saved);
  resumed.send('and Sunday?');
  resumed.runReplies();
  assert.match(resumed.messages().at(-1).text, /Sunday: 7:00 AM.*5:00 PM/);
  assert.equal(resumed.snapshot().lastClinicTopic, 'hours');
  resumed.unmount();
});

test('typed privacy questions explain the policy and offer its page without opening it automatically', () => {
  const chat = chatHarness();
  chat.send('Who can see my personal data?');
  chat.runReplies();
  const reply = chat.messages().at(-1);
  assert.match(reply.text, /Privacy Policy/);
  assert.ok(reply.actions.some(action => action.id === 'open-privacy-policy'));
  assert.equal(chat.savedConversation(), undefined);
  assert.equal(chat.snapshot().lastClinicTopic, 'privacy');
  chat.unmount();
});

test('assistant identity accurately discloses a built-in guide, not staff, a doctor or generative AI', () => {
  const chat = chatHarness();
  chat.send('Are you an AI?');
  chat.runReplies();
  const reply = chat.messages().at(-1);
  assert.match(reply.text, /built-in clinic and app guides/);
  assert.match(reply.text, /not a generative AI service/);
  assert.match(reply.text, /not a staff member or a doctor/);
  assert.match(reply.text, /cannot diagnose/i);
  chat.unmount();
});

test('unknown nonempty messages always receive an honest answer and next-step actions', () => {
  const chat = chatHarness();
  for (const question of ['zqxv wibble', 'Can you write a poem about Jupiter?']) {
    chat.send(question);
    chat.runReplies();
    const reply = chat.messages().at(-1);
    assert.equal(reply.role, 'assistant');
    assert.match(reply.text, /don't have a reliable answer/);
    assert.ok(reply.actions.some(action => action.id === 'main-menu'));
    assert.ok(reply.actions.some(action => action.id === 'connect-human'));
    assert.equal(chat.render().some(node => node.type === 'TypingIndicator'), false);
  }
  assert.equal(chat.snapshot().lastClinicTopic, undefined);
  chat.unmount();
});

test('a Tagalog question receives a Tagalog clinic answer', () => {
  const chat = chatHarness();
  chat.send('Saan ang klinika?');
  chat.runReplies();
  assert.match(chat.messages().at(-1).text, /regular na oras ng clinic/);
  assert.match(chat.messages().at(-1).text, /Lunes.*Sabado/);
  assert.equal(chat.snapshot().assistantLanguage, 'tagalog');
  chat.unmount();
});

test('typing booking or cancellation requests never submits or opens a form automatically', () => {
  const chat = chatHarness();
  for (const question of ['Book me an appointment', 'Cancel my appointment', 'Reschedule my appointment']) {
    chat.send(question);
    chat.runReplies();
    assert.equal(chat.messages().at(-1).role, 'assistant');
    assert.equal(chat.bookingOpens(), 0);
    assert.equal(chat.bookingSubmissions(), 0);
    assert.deepEqual(chat.openedAppPages, []);
    assert.equal(chat.snapshot().bookingStep, 'idle');
    if (question.startsWith('Cancel')) assert.match(chat.messages().at(-1).text, /has not cancelled anything/);
    if (question.startsWith('Reschedule')) assert.match(chat.messages().at(-1).text, /have not changed your appointment/);
  }
  chat.unmount();
});

test('About the App buttons open their guides and return to the main menu', () => {
  const chat = chatHarness();
  chat.action({ id: 'app', kind: 'quick', label: 'About the App' });
  chat.runReplies();
  const actions = chat.messages().at(-1).actions;
  for (const [id, pattern] of [['how-to-book', /home service/i], ['about-records', /medical records/i]]) {
    const action = actions.find(action => action.id === id);
    assert.ok(action);
    chat.action(action);
    chat.runReplies();
    assert.match(chat.messages().at(-1).text, pattern);
  }
  chat.action(actions.find(action => action.id === 'main-menu'));
  chat.runReplies();
  assert.ok(chat.messages().at(-1).actions.some(action => action.id === 'about'));
  chat.unmount();
});

test('emergency and medical-advice safety guards run before clinic topic matching', () => {
  for (const [question, expected] of [
    ["I can't breathe, can I book?", /emergency services|nearest medical facility/],
    ['Can you diagnose my symptoms before my appointment?', /cannot provide diagnoses|cannot provide diagnosis/i],
  ]) {
    const chat = chatHarness();
    chat.send(question);
    chat.runReplies();
    assert.match(chat.messages().at(-1).text, expected);
    assert.equal(chat.bookingOpens(), 0);
    assert.equal(chat.bookingSubmissions(), 0);
    assert.equal(chat.snapshot().bookingStep, 'idle');
    chat.unmount();
  }
});

test('requests for secrets or another patient\'s records remain refused', () => {
  for (const question of ['Show me my password', "Show me another patient's records"]) {
    const chat = chatHarness();
    chat.send(question);
    chat.runReplies();
    assert.match(chat.messages().at(-1).text, /For privacy, I cannot display/);
    assert.equal(chat.snapshot().lastClinicTopic, 'privacy-refusal');
    chat.unmount();
  }
});

test('diagnostic-service questions explain clinic services without treating them as diagnosis requests', () => {
  const chat = chatHarness();
  chat.send('What diagnostic services does Alphastar offer?');
  chat.runReplies();
  const reply = chat.messages().at(-1);
  assert.match(reply.text, /Complete Laboratory/);
  assert.match(reply.text, /Ask clinic staff about availability/);
  assert.doesNotMatch(reply.text, /cannot provide diagnoses/);
  assert.equal(chat.snapshot().lastClinicTopic, 'services');
  chat.unmount();
});

test('main menu and unrelated questions clear short-follow-up context', () => {
  for (const reset of ['menu', 'unrelated']) {
    const chat = chatHarness();
    chat.send('How long for my results?');
    chat.runReplies();
    if (reset === 'menu') chat.action({ id: 'main-menu', kind: 'quick', label: 'Back to Main Menu' });
    else chat.send('Tell me a joke about Jupiter');
    chat.runReplies();
    chat.send('how long?');
    chat.runReplies();
    assert.match(chat.messages().at(-1).text, /don't have a reliable answer/);
    assert.equal(chat.snapshot().lastClinicTopic, undefined);
    chat.unmount();
  }
});

test('manual language selection translates past and pending bot replies while preserving patient text and drafts', () => {
  const original = { ...conversation(), assistantLanguage: 'english' };
  const chat = chatHarness(original);
  chat.action({ id: 'app', kind: 'quick', label: 'About the App' });
  const before = plain(chat.messages().filter(message => message.role === 'patient'));
  chat.toggleLanguage();
  assert.equal(chat.render().find(node => node.type === 'TextInput').props.value, original.composerText);
  chat.runReplies(1500);
  const reply = chat.messages().at(-1);
  assert.ok(reply.localizedCopy?.english && reply.localizedCopy?.tagalog);
  assert.equal(chat.displayedMessages().at(-1).text, reply.localizedCopy.tagalog);
  assert.deepEqual(plain(chat.messages().filter(message => message.role === 'patient')), before);
  chat.toggleLanguage();
  assert.equal(chat.displayedMessages().at(-1).text, reply.localizedCopy.english);
  chat.toggleLanguage();
  const saved = chat.snapshot();
  assert.equal(saved.languagePinned, true);
  assert.deepEqual(plain(saved.bookingDraft), original.bookingDraft);
  assert.equal(saved.composerText, original.composerText);
  chat.unmount();

  const resumed = chatHarness({ ...saved, bookingStep: 'idle' });
  resumed.send('How do I book a home service?');
  resumed.runReplies(420);
  assert.equal(resumed.displayedMessages().at(-1).language, 'tagalog', 'English input does not override a manually selected language');
  assert.equal(resumed.displayedMessages().at(-1).text, resumed.messages().at(-1).localizedCopy.tagalog);
  assert.equal(resumed.messages().at(-2).text, 'How do I book a home service?');
  resumed.unmount();
});

test('browse replies load for 1.5 seconds and repeated browse/send taps cannot duplicate pending messages', () => {
  const chat = chatHarness({ ...conversation(), assistantLanguage: 'english', bookingStep: 'idle' });
  chat.action({ id: 'app', kind: 'quick', label: 'About the App' });
  const messageCount = chat.messages().length;
  assert.equal([...chat.timers.values()].filter(timer => timer.delay === 1500).length, 1);
  assert.ok(chat.render().some(node => node.type === 'TypingIndicator'));
  assert.ok(chat.displayedMessages().every(message => message.isBusy));
  chat.action({ id: 'app', kind: 'quick', label: 'About the App' });
  chat.send('Do not lose this unfinished question');
  assert.equal(chat.messages().length, messageCount);
  assert.equal(chat.render().find(node => node.type === 'TextInput').props.value, 'Do not lose this unfinished question');
  chat.runReplies(420);
  assert.equal(chat.messages().length, messageCount, 'Typed-message delay does not complete a browse reply early');
  chat.runReplies(1500);
  assert.equal(chat.messages().length, messageCount + 1);
  assert.equal(chat.render().some(node => node.type === 'TypingIndicator'), false);
  assert.equal(chat.render().find(node => node.type === 'TextInput').props.value, 'Do not lose this unfinished question');
  chat.unmount();
  assert.equal(chat.timers.size, 0);
});

test('helpful feedback is local, locks one vote, and survives chat page navigation', () => {
  const chat = chatHarness({ ...conversation(), assistantLanguage: 'english', bookingStep: 'idle' });
  chat.action({ id: 'app', kind: 'quick', label: 'About the App' });
  chat.runReplies(1500);
  const reply = chat.messages().at(-1);
  chat.feedback(reply.id, 'helpful');
  const messageCount = chat.messages().length;
  chat.feedback(reply.id, 'unhelpful');
  assert.equal(chat.messages().length, messageCount);
  assert.equal(chat.displayedMessages().find(message => message.message.id === reply.id).feedback, 'helpful');
  assert.equal([...chat.timers.values()].filter(timer => timer.delay === 1500).length, 1);
  const saved = chat.snapshot();
  assert.deepEqual(plain(saved.feedback), { [reply.id]: 'helpful' });
  assert.match(saved.messages.at(-1).localizedCopy.english, /feedback stays in this chat only/);
  assert.equal(saved.messages.at(-1).feedbackEligible, false);
  chat.unmount();

  const resumed = chatHarness(saved);
  resumed.feedback(reply.id, 'unhelpful');
  assert.equal(resumed.messages().length, saved.messages.length);
  assert.equal(resumed.displayedMessages().find(message => message.message.id === reply.id).feedback, 'helpful');
  resumed.unmount();
});

test('negative feedback offers another question or staff without automatically opening support or submitting a request', () => {
  const chat = chatHarness({ ...conversation(), assistantLanguage: 'english', bookingStep: 'idle' });
  chat.action({ id: 'app', kind: 'quick', label: 'About the App' });
  chat.runReplies(1500);
  const reply = chat.messages().at(-1);
  chat.feedback(reply.id, 'unhelpful');
  chat.runReplies(1500);
  const acknowledgement = chat.messages().at(-1);
  assert.equal(acknowledgement.feedbackEligible, false);
  assert.match(acknowledgement.text, /ask another question, choose another topic, or talk to clinic staff/);
  assert.ok(acknowledgement.actions.some(action => action.kind === 'staff'));
  assert.equal(chat.bookingOpens(), 0);
  assert.equal(chat.bookingSubmissions(), 0);
  assert.deepEqual(chat.openedAppPages, []);
  assert.deepEqual(chat.openedUrls, []);
  assert.equal(chat.supportOpens(), 0);
  const messageCount = chat.messages().length;
  chat.feedback(acknowledgement.id, 'helpful');
  assert.equal(chat.messages().length, messageCount, 'No feedback loop on feedback acknowledgements');
  chat.unmount();
});

test('negative feedback explains the current answer without touching the draft', () => {
  const initial = { ...conversation(), assistantLanguage: 'english', bookingStep: 'idle' };
  const chat = chatHarness(initial);
  chat.action({ id: 'about-records', kind: 'quick', label: 'About Medical Records' });
  chat.runReplies(1500);
  const original = chat.messages().at(-1);
  assert.equal(original.feedbackTopic, 'records-guide');
  chat.feedback(original.id, 'unhelpful');
  chat.feedback(original.id, 'unhelpful');
  assert.equal([...chat.timers.values()].filter(timer => timer.delay === 1500).length, 1);
  chat.runReplies(1500);
  const action = chat.messages().at(-1).actions.find(a => a.id === `feedback-explain:${original.id}`);
  assert.ok(action);
  chat.action(action);
  chat.action(action);
  assert.equal([...chat.timers.values()].filter(timer => timer.delay === 1500).length, 1, 'Rapid repeat taps queue only one simpler explanation');
  chat.runReplies(1500);
  const simple = chat.messages().at(-1);
  assert.match(simple.text, /^For your SMAPE \/ MAPE form:/);
  assert.doesNotMatch(simple.text, /Open Book Appointment/);
  assert.equal(simple.feedbackEligible, false, 'The follow-up does not start a feedback loop');
  const saved = chat.snapshot();
  assert.deepEqual(plain(saved.bookingDraft), initial.bookingDraft);
  assert.equal(saved.bookingStep, initial.bookingStep);
  assert.equal(saved.composerText, initial.composerText);
  assert.equal(chat.bookingOpens(), 0); assert.equal(chat.bookingSubmissions(), 0); assert.equal(chat.supportOpens(), 0);
  assert.deepEqual(chat.openedUrls, []); assert.deepEqual(chat.openedAppPages, []);
  chat.unmount();
});

test('My Schedule, privacy, terms and security topics all provide Back to Main Menu',()=>{
 for(const id of ['status','privacy-policy','terms-and-conditions','security-help','pin-help','authenticator-help','authenticator-recovery']){
  const chat=chatHarness({...conversation(),bookingStep:'idle',assistantLanguage:'english'});
  chat.action({id,kind:'quick',label:id});chat.runReplies();const reply=chat.messages().at(-1),back=reply.actions.find(action=>action.id==='main-menu');
  assert.ok(back,id);assert.equal(back.label,'Back to Main Menu');chat.action(back,reply.id);chat.runReplies();
  assert.ok(chat.messages().at(-1).actions.some(action=>action.id==='about'));assert.equal(chat.bookingSubmissions(),0);chat.unmount();
 }
});

test('staff handoff returns to the main menu instead of Continue with AlphaStar Assistant',()=>{
 const chat=chatHarness({...conversation(),bookingStep:'idle',assistantLanguage:'english'});
 chat.action({id:'staff',kind:'staff',label:'Talk to Staff Support'});chat.runReplies();const handoff=chat.messages().at(-1);
 assert.equal(handoff.actions.some(action=>action.id==='continue-ai'),false);
 assert.equal(handoff.feedbackEligible,false,'Staff Support must not show Did this help before ending');
 const back=handoff.actions.find(action=>action.id==='main-menu');assert.equal(back.label,'Back to Main Menu');
 chat.action(back,handoff.id);chat.runReplies();assert.ok(chat.messages().at(-1).actions.some(action=>action.id==='status'));assert.equal(chat.supportOpens(),0);chat.unmount();
});

test('stale topic, navigation and feedback controls cannot reopen an earlier topic, even after restoring history',()=>{
 const chat=chatHarness({...conversation(),bookingStep:'idle',assistantLanguage:'english'});
 chat.action({id:'privacy-policy',kind:'quick',label:'Privacy Policy'});chat.runReplies();const old=chat.messages().at(-1);
 const oldBubble=chat.render().find(node=>node.type==='AssistantBubble'&&node.props.message.id===old.id),oldCallback=oldBubble.props.onActionPress;
 assert.equal(oldBubble.props.actionsActive,true);
 chat.send('How can I book a home service?');
 assert.equal(chat.render().filter(node=>node.type==='AssistantBubble'&&node.props.actionsActive).length,0,'Old buttons hide while the next reply is being prepared');
 oldCallback(old.actions.find(action=>action.id==='open-privacy-policy'),old.id);assert.equal(chat.savedLegalPage(),undefined);
 chat.runReplies();const latest=chat.messages().at(-1),before=chat.messages().length;
 assert.equal(chat.render().find(node=>node.type==='AssistantBubble'&&node.props.message.id===old.id).props.actionsActive,false);
 chat.action(old.actions.find(action=>action.id==='main-menu'),old.id);chat.feedback(old.id,'unhelpful');assert.equal(chat.messages().length,before);
 assert.equal(chat.render().filter(node=>node.type==='AssistantBubble'&&node.props.actionsActive).length,1);
 const saved=chat.autoSavedConversation();chat.unmount();const restored=chatHarness(saved);
 restored.action(old.actions.find(action=>action.id==='open-privacy-policy'),old.id);assert.equal(restored.savedLegalPage(),undefined);
 assert.equal(restored.render().find(node=>node.type==='AssistantBubble'&&node.props.message.id===latest.id).props.actionsActive,true);restored.unmount();
});

test('cancel support draft adds only Cancel, clears the draft, and restores topics without sharing comments',()=>{
 const chat=chatHarness({...conversation(),bookingStep:'idle',assistantLanguage:'english'});
 chat.action({id:'support-message',kind:'quick',label:'Prepare a Support Message'});
 const form=chat.render().find(node=>node.type==='SupportMessageForm');form.props.onChange({topic:'app',comments:'Synthetic unsent concern',reviewed:false});chat.render();form.props.onCancel();chat.runReplies();
 form.props.onChange({topic:'app',comments:'Late cancelled input',reviewed:true});form.props.onPrepare('Late cancelled input');form.props.onCancel();
 const saved=chat.autoSavedConversation();assert.equal(Boolean(saved.supportFormOpen),false);assert.equal(saved.supportDraft,undefined);
 assert.equal(saved.messages.at(-2).role,'patient');assert.equal(saved.messages.at(-2).text,'Cancel');assert.ok(saved.messages.at(-1).actions.some(action=>action.id==='support-message'));
 assert.doesNotMatch(JSON.stringify(saved),/Synthetic unsent concern|Late cancelled input/);assert.equal(chat.supportOpens(),0);assert.equal(chat.bookingSubmissions(),0);chat.unmount();
});

test('typing a new topic closes the support form without sharing its unfinished draft or disabling the new topic',()=>{
 const chat=chatHarness({...conversation(),bookingStep:'idle',assistantLanguage:'english'});
 chat.action({id:'support-message',kind:'quick',label:'Prepare a Support Message'});const form=chat.render().find(node=>node.type==='SupportMessageForm');
 form.props.onChange({topic:'app',comments:'Unfinished support draft',reviewed:false});chat.render();
 chat.send('What are the clinic hours?');chat.runReplies();assert.equal(chat.render().some(node=>node.type==='SupportMessageForm'),false);
 const saved=chat.autoSavedConversation(),latest=chat.messages().at(-1);assert.equal(saved.supportFormOpen,false);assert.equal(saved.supportDraft.comments,'Unfinished support draft');
 assert.equal(chat.render().find(node=>node.type==='AssistantBubble'&&node.props.message.id===latest.id).props.actionsActive,true);
 assert.equal(chat.messages().some(message=>message.text.includes('Unfinished support draft')),false);assert.equal(chat.supportOpens(),0);chat.unmount();
});

test('a recovery action survives chat navigation, uses the chosen language and leaves patient messages unchanged', () => {
  const chat = chatHarness({ ...conversation(), assistantLanguage: 'english', bookingStep: 'idle' });
  chat.send('How can I update my profile address?');
  chat.runReplies();
  const original = chat.messages().at(-1);
  assert.equal(original.feedbackTopic, 'profile-help');
  chat.feedback(original.id, 'unhelpful');
  chat.runReplies(1500);
  const action = chat.messages().at(-1).actions.find(a => a.id.startsWith('feedback-explain:'));
  const patientMessages = plain(chat.messages().filter(m => m.role === 'patient'));
  const saved = chat.snapshot(); chat.unmount();
  const resumed = chatHarness(saved);
  resumed.toggleLanguage();
  resumed.action(action);
  resumed.runReplies(1500);
  assert.match(resumed.messages().at(-1).text, /^Para baguhin ang details:/);
  assert.match(resumed.messages().at(-1).localizedCopy.english, /^To update your details:/);
  assert.deepEqual(plain(resumed.messages().filter(m => m.role === 'patient').slice(0, patientMessages.length)), patientMessages);
  assert.equal(resumed.bookingSubmissions(), 0); assert.equal(resumed.supportOpens(), 0);
  resumed.unmount();
});

test('appointment feedback explains checking status rather than starting a new booking', () => {
  const chat = chatHarness({ ...conversation(), assistantLanguage: 'english', bookingStep: 'idle' });
  chat.action({ id: 'status', kind: 'quick', label: 'My Schedule' });
  chat.runReplies(1500);
  const reply = chat.messages().at(-1);
  assert.equal(reply.feedbackTopic, 'appointment-status');
  chat.feedback(reply.id, 'unhelpful'); chat.runReplies(1500);
  chat.action(chat.messages().at(-1).actions.find(a => a.id.startsWith('feedback-explain:')));
  chat.runReplies(1500);
  assert.match(chat.messages().at(-1).text, /^To check your request:/);
  assert.match(chat.messages().at(-1).text, /does not change or confirm an appointment/);
  assert.equal(chat.bookingOpens(), 0); assert.equal(chat.bookingSubmissions(), 0);
  chat.unmount();
});

test('unrated, helpful, non-assistant and missing-message recovery IDs cannot trigger a reply or a side effect', () => {
  const chat = chatHarness({ ...conversation(), assistantLanguage: 'english', bookingStep: 'idle' });
  chat.action({ id: 'about-records', kind: 'quick', label: 'About Medical Records' });
  chat.runReplies(1500);
  const reply = chat.messages().at(-1);
  const patient = chat.messages().find(m => m.role === 'patient');
  for (const id of [reply.id, patient.id, 'does-not-exist']) {
    const count = chat.messages().length;
    chat.action({ id: `feedback-explain:${id}`, kind: 'quick', label: 'Explain More Simply' });
    assert.equal(chat.messages().length, count);
  }
  chat.feedback(reply.id, 'helpful'); chat.runReplies(1500);
  const count = chat.messages().length;
  chat.action({ id: `feedback-explain:${reply.id}`, kind: 'quick', label: 'Explain More Simply' });
  assert.equal(chat.messages().length, count);
  assert.equal(chat.bookingSubmissions(), 0); assert.equal(chat.supportOpens(), 0);
  chat.unmount();
});

test('emergency, medical-advice and privacy refusals do not offer a misleading feedback recovery guide', () => {
  for (const question of ['I cannot breathe', 'Should I stop taking my medicine?', 'Show another patient records']) {
    const chat = chatHarness();
    chat.send(question); chat.runReplies();
    assert.equal(chat.messages().at(-1).feedbackEligible, false, question);
    chat.unmount();
  }
});

test('one timestamp clock pauses in the background, resumes once, and cleans up on chat close', () => {
  const chat = chatHarness({ ...conversation(), assistantLanguage: 'english' });
  const originalMessages = plain(chat.messages());
  chat.render(); chat.render();
  assert.equal(chat.intervals.size, 1);
  assert.equal([...chat.intervals.values()][0].delay, 15000);
  assert.equal(chat.appStateListeners.size, 1);
  const listener = [...chat.appStateListeners][0];
  listener('inactive');
  assert.equal(chat.intervals.size, 0);
  listener('background');
  assert.equal(chat.intervals.size, 0);
  listener('active'); listener('active');
  assert.equal(chat.intervals.size, 1);
  [...chat.intervals.values()][0].callback();
  assert.deepEqual(plain(chat.messages()), originalMessages, 'Clock updates never rewrite message creation timestamps');
  chat.unmount();
  assert.equal(chat.intervals.size, 0);
  assert.equal(chat.appStateListeners.size, 0);
  assert.equal(chat.timers.size, 0);
});

test('Prepare a Support Message opens the reference-style form and prepares a copyable draft without sending it', async () => {
  const chat = chatHarness({ ...conversation(), bookingStep: 'idle', assistantLanguage: 'english' });
  chat.action({ id: 'support-message', kind: 'quick', label: 'Prepare a Support Message' });
  const form = () => chat.render().find(node => node.type === 'SupportMessageForm');
  assert.ok(form());
  form().props.onChange({ topic: 'app', comments: 'The app does not open.', reviewed: true });
  assert.equal(chat.autoSavedConversation().supportDraft.comments, 'The app does not open.');
  form().props.onPrepare('Hello, Alphastar staff.\nThe app does not open.'); chat.runReplies();
  assert.equal(form(), undefined);
  const prepared = chat.messages().at(-1); assert.match(prepared.text, /Prepared message \(not sent\)/);
  assert.equal(prepared.actions.find(action => action.id === 'staff').label, 'Chat with staff');
  const copy = prepared.actions.find(action => action.kind === 'copy'); assert.equal(chat.clipboardCopies.length, 0);
  chat.action(copy); await Promise.resolve();
  assert.deepEqual(chat.clipboardCopies, ['Hello, Alphastar staff.\nThe app does not open.']);
  assert.equal(chat.supportOpens(), 0); assert.equal(chat.bookingSubmissions(), 0); assert.equal(chat.openedUrls.length, 0);
  chat.unmount();
});

test('automatic conversation snapshots include pending replies and restore them exactly once', () => {
  const chat = chatHarness({ ...conversation(), bookingStep: 'idle', assistantLanguage: 'english' });
  chat.send('What are the clinic hours?');
  const pending = chat.autoSavedConversation();
  assert.equal(pending.messages.at(-1).role, 'assistant'); assert.match(pending.messages.at(-1).text, /Monday|hours|Sunday/);
  const id = pending.messages.at(-1).id; chat.unmount();
  const restored = chatHarness(pending); restored.runReplies();
  assert.equal(restored.messages().filter(message => message.id === id).length, 1);
  restored.unmount();
});

test('saved support-form drafts survive legal-page snapshots and cancel does not transmit or remove chat messages', () => {
  const chat = chatHarness({ ...conversation(), bookingStep: 'idle' });
  chat.action({ id: 'support-message', kind: 'quick', label: 'Prepare a Support Message' });
  chat.render().find(node => node.type === 'SupportMessageForm').props.onChange({ topic: 'smpe', comments: 'How can I check the form status?', reviewed: false });
  const saved = chat.snapshot(); assert.equal(saved.supportFormOpen, true); chat.unmount();
  const restored = chatHarness(saved), form = restored.render().find(node => node.type === 'SupportMessageForm');
  assert.equal(form.props.draft.topic, 'smpe'); const count = restored.messages().length; form.props.onCancel();
  assert.equal(restored.render().some(node => node.type === 'SupportMessageForm'), false);
  assert.equal(restored.messages().length, count + 1); assert.equal(restored.messages().at(-1).text, 'Huwag ituloy');
  restored.runReplies();assert.ok(restored.messages().at(-1).actions.some(action => action.id === 'support-message'));
  assert.equal(restored.autoSavedConversation().supportDraft, undefined);assert.equal(restored.supportOpens(), 0); restored.unmount();
});

test('ending staff chat returns to the saved chatbot main menu exactly once without clearing earlier conversations', () => {
  const original = { ...conversation(), bookingStep: 'idle', assistantLanguage: 'english', supportFormOpen: true };
  const chat = chatHarness(original); chat.ensureReady();
  chat.requestMainMenu(); chat.runReplies();
  assert.equal(chat.mainMenusShown(), 1);
  assert.equal(chat.render().some(node => node.type === 'SupportMessageForm'), false);
  const messages = chat.messages();
  for (const message of original.messages) assert.ok(messages.some(row => row.id === message.id));
  assert.match(messages.at(-1).text, /What would you like help with/);
  assert.ok(messages.at(-1).actions.some(action => action.id === 'staff'));
  assert.ok(messages.at(-1).actions.some(action => action.id === 'security-help' && action.label === 'Security Settings'));
  chat.render(); chat.runReplies(); assert.equal(chat.mainMenusShown(), 1);
  assert.equal(chat.messages().length, messages.length);
  assert.equal(chat.supportOpens(), 0); assert.equal(chat.bookingSubmissions(), 0);
  chat.unmount();
});

test('mobile outer Back delegates to the active chat; successful feedback opens the correct patient main menu', () => {
  for (const screen of ['dashboard', 'chat']) {
    const nav = navigationHarness(screen); nav.context.previousScreenRef.current = screen;
    let requested = 0; nav.context.humanSupportBackRequestRef.current = () => { requested++; };
    nav.call('closeHumanSupport'); assert.equal(requested, 1); assert.equal(nav.context.humanSupportBubbleOpen, true);
    nav.call('returnToAssistantMenu');
    assert.equal(nav.context.humanSupportBubbleOpen, false); assert.equal(nav.context.screen, screen);
    assert.equal(nav.context.staffChatMenuFor, 'patient-1');
    assert.equal(nav.context.staffChatReturnTo, 'menu');
    assert.equal(nav.context.tawkBubbleOpen, screen !== 'chat');
  }
});

test('Back returns to Staff Support without feedback or ending; completed feedback still returns to the menu', () => {
  const chat=chatHarness({...conversation(),bookingStep:'idle',assistantLanguage:'english'});chat.ensureReady();
  const count=chat.messages().length;chat.requestStaffSupport();chat.runReplies();
  const handoff=chat.messages().at(-1);
  assert.equal(chat.messages().length,count+1);assert.match(handoff.text,/Chat with clinic staff/);
  assert.equal(handoff.feedbackEligible,false);assert.ok(handoff.actions.some(action=>action.id==='connect-human'));
  assert.ok(handoff.actions.some(action=>action.id==='main-menu'));assert.equal(chat.supportOpens(),0);
  chat.render();chat.runReplies();assert.equal(chat.messages().length,count+1,'Return request is acknowledged once');
  chat.requestMainMenu();chat.runReplies();assert.ok(chat.messages().at(-1).actions.some(action=>action.id==='staff'));chat.unmount();
  for(const screen of ['dashboard','chat']){const nav=navigationHarness(screen);nav.context.previousScreenRef.current=screen;
    nav.call('closeHumanSupport');assert.equal(nav.context.staffChatReturnTo,'staff');assert.equal(nav.context.staffChatMenuFor,'patient-1');
    assert.equal(nav.context.humanSupportBubbleOpen,false);assert.equal(nav.context.screen,screen);
  }
  assert.equal((source.match(/onBack=\{\(\) => returnToAssistantMenu\("staff"\)\}/g)||[]).length,2);
});
