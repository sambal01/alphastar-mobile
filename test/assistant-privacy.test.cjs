const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

const source = fs.readFileSync(path.join(__dirname, '../src/App.tsx'), 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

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
function chatHarness(initialConversation, { today = '2026-09-25' } = {}) {
  const slots = [];
  const timers = new Map();
  const openedUrls = [];
  const openedAppPages = [];
  const alerts = [];
  let bookingOpens = 0;
  let bookingSubmissions = 0;
  let cursor = 0;
  let timerId = 0;
  let dirty = false;
  let pendingEffects = [];
  let savedConversation;
  const context = {
    React,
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
    clinicDate: () => today,
    Linking: { async openURL(url) { openedUrls.push(url); } },
    Alert: { alert(...args) { alerts.push(args); } },
    KeyboardAvoidingView: 'KeyboardAvoidingView', View: 'View', Text: 'Text',
    ScrollView: 'ScrollView', TextInput: 'TextInput', Pressable: 'Pressable',
    ActivityIndicator: 'ActivityIndicator', AssistantBubble: 'AssistantBubble',
    TypingIndicator: 'TypingIndicator', AppIcon: 'AppIcon',
    Platform: { OS: 'android' }, styles: new Proxy({}, { get: () => ({}) }), tawkHeaderHeight: 56,
  };
  evaluate([
    'services', 'assistantQuickActions', 'assistantAboutActions', 'assistantAppActions', 'blankAssistantBookingDraft', 'assistantMessageId',
    'makeAssistantMessage', 'replyForLanguage', 'detectAssistantLanguage',
    'isUrgentMedicalConcern', 'isMedicalAdviceRequest', 'Chat',
  ].map(declaration).join('\n') + '\nglobalThis.Chat = Chat; globalThis.clinicServices = services;', context);
  const props = {
    appointments: [], chatHeight: 500, initialConversation,
    patientName: 'Test Patient', patientEmail: 'patient@example.test', patientPhone: '09123456789',
    onBack() {}, onOpenHumanSupport() {}, onRefreshAppointments: async () => {},
    onOpenAppPage(page) { openedAppPages.push(page); },
    onOpenBooking() { bookingOpens++; },
    onSubmitAppointment: async () => { bookingSubmissions++; }, onOpenPrivacyPolicy: value => { savedConversation = value; },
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
    savedConversation: () => savedConversation,
    messages: () => render().filter(node => node.type === 'AssistantBubble').map(node => node.props.message),
    setComposer(text) { render().find(node => node.type === 'TextInput').props.onChangeText(text); },
    send(text) {
      this.setComposer(text);
      render().find(node => node.props?.accessibilityLabel === 'Send message').props.onPress();
    },
    action(action) { render().find(node => node.type === 'AssistantBubble').props.onActionPress(action); },
    snapshot() {
      this.action({ id: 'open-privacy-policy', kind: 'quick', label: 'View Privacy Policy' });
      return savedConversation;
    },
    runReplies(delay = 420) {
      for (const [id, timer] of [...timers]) {
        if (timer.delay !== delay) continue;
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
    timers,
  };
}

function navigationHarness(screen = 'dashboard') {
  let pendingState = {};
  const context = {
    screen, session: { uid: 'patient-1' }, tawkBubbleOpen: screen !== 'chat',
    tawkPromptVisible: true, humanSupportBubbleOpen: true, keyboardDismissals: 0,
    rescheduleTarget: null,
    appointmentForm: { date: '2026-10-01', notes: 'Keep this draft', serviceName: 'CBC', time: '08:00' },
    clinicDate: () => '2026-09-25',
    assistantPrivacyReturnRef: { current: null }, previousScreenRef: { current: 'dashboard' },
    Keyboard: { dismiss() { context.keyboardDismissals++; } },
    tawkBubbleProgress: { stopAnimation() {}, setValue() {} },
    Animated: { spring: () => ({ start() {} }) },
    setRecordsFormOpen() {}, setSavedRecordOpenRequest() {}, setScheduleHistoryOpen() {},
    setTawkPromptVisible(value) { pendingState.tawkPromptVisible = value; },
    setTawkBubbleOpen(value) { pendingState.tawkBubbleOpen = value; },
    setHumanSupportBubbleOpen(value) { pendingState.humanSupportBubbleOpen = value; },
    setRescheduleTarget(value) { pendingState.rescheduleTarget = value; },
    setAppointmentForm(value) { pendingState.appointmentForm = typeof value === 'function' ? value(context.appointmentForm) : value; },
    setScreen(value) { pendingState.screen = value; },
  };
  evaluate([
    'openScreen', 'openTawkAssistant', 'showTawkAssistant',
    'openAssistantPrivacyPolicy', 'returnFromPrivacyPolicy', 'openAssistantPage', 'openAssistantBooking',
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
      const inputs = findNodes(node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === 'Chat')
        .map(node => node.attributes.properties.find(attribute => attribute.name?.getText(ast) === 'initialConversation'));
      return inputs.map(input => {
        assert.ok(input, 'Every Chat presentation needs its resume state');
        return evaluate(`(() => { ${declaration('assistantPrivacyReturn')}\nreturn (${input.initializer.expression.getText(ast)}); })();`, context);
      });
    },
    chatBookingCallbacks() {
      return findNodes(node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === 'Chat')
        .map(node => {
          const input = node.attributes.properties.find(attribute => attribute.name?.getText(ast) === 'onOpenBooking');
          assert.ok(input, 'Every Chat presentation needs its booking navigation callback');
          return evaluate(`(${input.initializer.expression.getText(ast)});`, context);
        });
    },
    chatAppPageCallbacks() {
      return findNodes(node => ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === 'Chat')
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
  assert.equal(chat.messages().at(-1).text, 'Privacy Policy');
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
  assert.deepEqual(plain(saved), { ...original, composerText: 'Updated question before opening Privacy' });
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
  assert.equal(chat.messages().some(message => /regular clinic schedule/.test(message.text)), false);

  const saved = chat.snapshot();
  const pending = saved.messages.filter(message => /regular clinic schedule/.test(message.text));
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
  assert.equal(chat.snapshot().messages.filter(message => /regular clinic schedule/.test(message.text)).length, 1);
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

test('the main menu puts About Alphastar and About the App first, then opens clinic topics', () => {
  const chat = chatHarness();
  chat.render();
  chat.runReplies(3000);
  const menu = chat.messages()[0].actions;
  assert.deepEqual(plain(menu.map(({ id, label }) => ({ id, label }))), [
    { id: 'about', label: 'About Alphastar' },
    { id: 'app', label: 'About the App' },
    { id: 'status', label: 'My Appointment' },
    { id: 'privacy-policy', label: 'Privacy Policy' },
    { id: 'staff', label: 'Talk to Agent Support' },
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
    { id: 'parking', label: 'Vehicle Parking' },
    { id: 'home-service', label: 'Home Service' },
    { id: 'license', label: 'Is Alphastar Licensed?' },
    { id: 'main-menu', label: 'Back to Main Menu' },
  ]);
  chat.unmount();
});

test('About the App opens its three guides and a return to the main menu', () => {
  const chat = chatHarness({ ...conversation(), assistantLanguage: 'english' });
  chat.action({ id: 'app', kind: 'quick', label: 'About the App' });
  chat.runReplies();
  const reply = chat.messages().at(-1);
  assert.equal(reply.role, 'assistant');
  assert.ok(reply.text.trim().length > 20);
  assert.deepEqual(plain(reply.actions.map(({ id, label }) => ({ id, label }))), [
    { id: 'how-to-book', label: 'How to Book an Appointment' },
    { id: 'about-records', label: 'About Medical Records' },
    { id: 'about-queue', label: 'About the Queue' },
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
      { id: 'staff', label: 'Ask Agent Support', kind: 'staff' },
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
    assert.ok(reply.actions.some(action => action.id === 'about'), `${id} needs a way back to About`);
    return reply;
  };
  assert.match(replyTo('hours').text, /Monday.*Saturday/i);
  const serviceReply = replyTo('services');
  for (const service of chat.services) assert.ok(serviceReply.text.includes(service), `Missing service: ${service}`);
  const parking = replyTo('parking').text;
  assert.match(parking, /no car parking|no parking (?:space )?for cars|does not (?:have|offer).*car parking/i);
  assert.match(parking, /1\s*[-–]\s*3.*motorcycle|one to three.*motorcycle/i);
  const home = replyTo('home-service').text;
  assert.match(home, /staff/i);
  assert.match(home, /coverage|area/i);
  assert.match(home, /fee|cost|charge/i);
  assert.match(home, /availab/i);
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

test('About reference buttons open the clinic website and published license page', () => {
  const chat = chatHarness({ ...conversation(), assistantLanguage: 'english' });
  for (const id of ['clinic-website', 'license-source']) chat.action({ id, kind: 'quick', label: id });
  assert.deepEqual(chat.openedUrls, [
    'https://alphastarlabclinic.com/',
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
