const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../src/App.tsx'), 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

function functionCode(name) {
  const declaration = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.ok(declaration, `Missing function: ${name}`);
  return declaration.getText(ast);
}

const compiled = ts.transpileModule(
  ['safeJsonForHtml', 'buildTawkChatHtml'].map(functionCode).join('\n'),
  { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
).outputText;
const htmlContext = {};
vm.runInNewContext(compiled, htmlContext);
const plain = value => JSON.parse(JSON.stringify(value));

// Execute the generated page, with no browser, external script, network, or real patient data.
function chatPage(options = {}) {
  const messages = [];
  const logins = [];
  const attributes = [];
  const events = [];
  const scripts = [];
  const startOptions = [];
  const timers = new Map();
  let now = 0;
  let timerId = 0;
  let maximized = false;
  let maximizeCalls = 0;
  let showCalls = 0;
  let startCalls = 0;
  const identity = options.identity || { userId: 'patient-test-a', hash: 'a'.repeat(64) };
  const login = (data, callback) => { logins.push({ data: plain(data), callback }); };
  const api = {
    login,
    showWidget() { showCalls++; },
    maximize() { maximizeCalls++; },
    isChatMaximized() { return maximized; },
    getStatus() { return options.status || 'online'; },
    start(startConfig) {
      startCalls++;
      startOptions.push(plain(startConfig));
      if (options?.startError) throw new Error('Private connection detail');
    },
    setAttributes(data, callback) {
      attributes.push(plain(data));
      callback?.(options.handoffError);
    },
    addEvent(name, data, callback) {
      events.push({ name, data: plain(data) });
      callback?.(options.handoffError);
    },
  };
  if (options.loginInitiallyMissing) delete api.login;
  const window = {
    Tawk_API: api,
    ReactNativeWebView: { postMessage(message) { messages.push(message); } },
    setTimeout(callback, delay = 0) {
      const id = ++timerId;
      timers.set(id, { callback, at: now + delay });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
  };
  const document = {
    body: { classList: { add() {}, remove() {} } },
    createElement(tag) { return { tag }; },
    head: { appendChild(script) { scripts.push(script); } },
  };
  const html = htmlContext.buildTawkChatHtml(
    { embedUrl: 'https://embed.tawk.to/test-property/test-widget' },
    options.patientId ?? 'PAT-TEST-001',
    identity,
  );
  const inlineScripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.equal(inlineScripts.length, 1, 'The page must contain only its intended inline script');
  vm.runInNewContext(inlineScripts[0][1], {
    window, document, setTimeout: window.setTimeout, clearTimeout: window.clearTimeout,
  });

  function advance(milliseconds) {
    const until = now + milliseconds;
    let executions = 0;
    while (true) {
      const next = [...timers].filter(([, timer]) => timer.at <= until)
        .sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
      if (!next) break;
      assert.ok(++executions < 1000, 'Unexpected unbounded timer loop');
      const [id, timer] = next;
      timers.delete(id);
      now = timer.at;
      timer.callback();
    }
    now = until;
  }

  return {
    api, html, identity, messages, logins, attributes, events, scripts, startOptions, advance,
    installLogin() { api.login = login; },
    finishLogin(error) {
      assert.equal(logins.length, 1, 'Login must have started exactly once');
      logins[0].callback(error);
    },
    markMaximized() { maximized = true; },
    get maximizeCalls() { return maximizeCalls; },
    get showCalls() { return showCalls; },
    get startCalls() { return startCalls; },
  };
}

function authenticatedPage(options) {
  const page = chatPage(options);
  page.api.onBeforeLoad();
  page.finishLogin();
  page.api.onLoad();
  page.advance(1000);
  return page;
}

test('each page holds anonymous startup and authenticates once with its own patient identity', () => {
  for (const userId of ['patient-test-a', 'patient-test-b']) {
    const page = chatPage({ identity: { userId, hash: 'b'.repeat(64) } });
    assert.equal(page.api.autoStart, false);
    assert.equal(page.startCalls, 0);
    assert.equal(page.showCalls, 0);
    assert.equal(page.logins.length, 0);
    assert.equal(page.scripts[0].src, 'https://embed.tawk.to/test-property/test-widget');
    page.api.onBeforeLoad();
    page.api.onBeforeLoad();
    page.api.onLoad();
    assert.equal(page.logins.length, 1);
    assert.equal(page.logins[0].data.userId, userId);
    assert.equal(page.logins[0].data.hash, 'b'.repeat(64));
    assert.equal(page.startCalls, 0, 'The socket must not start before signed login completes');
    assert.equal(page.messages.includes('tawk-ready'), false);
  }
});

test('a successful signed login explicitly starts the widget connection once', () => {
  const page = chatPage();
  page.api.onBeforeLoad();
  page.api.onLoad();
  assert.equal(page.startCalls, 0);
  assert.equal(page.showCalls, 0);
  page.finishLogin();
  assert.equal(page.startCalls, 1);
  assert.deepEqual(page.startOptions, [{ showWidget: true }]);
  page.api.onBeforeLoad();
  page.api.onLoad();
  assert.equal(page.startCalls, 1);
});

test('a failed widget connection reports a generic error and never opens a chat', () => {
  const page = chatPage({ startError: true });
  page.api.onBeforeLoad();
  page.finishLogin();
  page.api.onLoad();
  page.advance(31_000);
  assert.equal(page.messages.includes('tawk-error'), true);
  assert.equal(page.messages.includes('tawk-ready'), false);
  assert.equal(page.showCalls, 0);
  assert.doesNotMatch(page.messages.join('\n'), /patient-test-a|aaaa|Private/);
});

test('login can become available at onLoad without consuming the authentication attempt early', () => {
  const page = chatPage({ loginInitiallyMissing: true });
  page.api.onBeforeLoad();
  assert.equal(page.messages.includes('tawk-auth-error'), false);
  assert.equal(page.logins.length, 0);
  page.installLogin();
  page.api.onLoad();
  page.api.onBeforeLoad();
  assert.equal(page.logins.length, 1);
});

test('readiness requires successful login, rendered widget, and actual maximization', () => {
  const page = chatPage();
  page.api.onBeforeLoad();
  page.api.onChatMaximized();
  assert.equal(page.messages.includes('tawk-ready'), false, 'An unauthenticated widget is never ready');
  page.finishLogin();
  page.advance(2000);
  assert.equal(page.messages.includes('tawk-ready'), false, 'A widget not yet rendered is not ready');
  page.api.onLoad();
  page.advance(2000);
  assert.ok(page.maximizeCalls > 0);
  assert.equal(page.messages.includes('tawk-ready'), false, 'Calling maximize is not evidence of success');
  page.api.onChatMaximized();
  assert.equal(page.messages.includes('tawk-ready'), true);
  page.advance(31_000);
  assert.equal(page.messages.includes('tawk-timeout'), false, 'A ready session must not time out');
});

test('an already-maximized widget can become ready after render and authentication', () => {
  const page = chatPage();
  page.markMaximized();
  page.api.onBeforeLoad();
  page.api.onLoad();
  assert.equal(page.messages.includes('tawk-ready'), false);
  page.finishLogin();
  page.advance(2000);
  assert.equal(page.messages.includes('tawk-ready'), true);
});

test('startup deadline catches a callable maximize that never actually opens the widget', () => {
  const page = authenticatedPage();
  page.advance(28_999);
  assert.equal(page.messages.includes('tawk-timeout'), false);
  page.advance(2);
  assert.equal(page.messages.includes('tawk-timeout'), true);
  assert.equal(page.messages.includes('tawk-ready'), false);
});

test('login failure remains closed and never exposes raw error or patient identity through the bridge', () => {
  const page = chatPage({ summary: 'Private handoff text' });
  page.api.onBeforeLoad();
  page.finishLogin(new Error(`Rejected ${page.identity.userId}: ${page.identity.hash}`));
  page.api.onLoad();
  page.api.onChatMaximized();
  page.api.onChatMessageVisitor('Private patient message');
  page.advance(31_000);
  assert.equal(page.messages.includes('tawk-auth-error'), true);
  assert.equal(page.messages.includes('tawk-ready'), false);
  assert.equal(page.messages.includes('tawk-message-sent'), false);
  assert.equal(page.showCalls, 0);
  assert.equal(page.startCalls, 0);
  assert.equal(page.attributes.length, 0);
  assert.equal(page.events.length, 0);
  assert.doesNotMatch(page.messages.join('\n'), /patient-test-a|aaaa|Rejected|Private/);
});

test('support events are gated on authentication and contain only fixed, non-sensitive signals', () => {
  const page = chatPage();
  const fireEvents = () => {
    page.api.onStatusChange('online');
    page.api.onStatusChange('away');
    page.api.onStatusChange('offline');
    page.api.onStatusChange('private-unexpected-status');
    page.api.onChatMessageVisitor('Private patient message');
    page.api.onChatMessageAgent('Private staff message');
    page.api.onAgentJoinChat({ name: 'Private agent name', id: 'secret-agent-id' });
    page.api.onOfflineSubmit({ email: 'private@example.test', message: 'Private offline message' });
  };
  fireEvents();
  assert.deepEqual(page.messages, []);
  page.api.onBeforeLoad();
  page.finishLogin();
  page.api.onLoad();
  fireEvents();
  for (const signal of [
    'tawk-status-online', 'tawk-status-away', 'tawk-status-offline',
    'tawk-message-sent', 'tawk-agent-replied', 'tawk-agent-joined', 'tawk-offline-submitted',
  ]) assert.ok(page.messages.includes(signal), `Missing bridge event: ${signal}`);
  assert.doesNotMatch(page.messages.join('\n'), /Private|private|secret|patient-test-a|aaaa/);
});

test('only patient ID metadata is shared once after authentication and rendering', () => {
  const page = chatPage({ patientId: 'P'.repeat(600) });
  page.api.onBeforeLoad();
  page.finishLogin();
  page.advance(1000);
  assert.equal(page.attributes.length, 0, 'Metadata must wait for widget rendering');
  assert.equal(page.events.length, 0);
  page.api.onLoad();
  page.advance(2000);
  page.api.onChatMaximized();
  page.api.onLoad();
  page.advance(31_000);
  assert.equal(page.attributes.length, 1);
  assert.equal(page.events.length, 1);
  assert.deepEqual(Object.keys(page.attributes[0]), ['patient-id']);
  assert.equal(page.attributes[0]['patient-id'], 'P'.repeat(255));
  assert.equal(page.events[0].name, 'alpha-star-mobile-support-opened');
  assert.deepEqual(page.events[0].data, page.attributes[0]);
  for (const value of Object.values(page.attributes[0])) {
    assert.ok(value.length > 0 && value.length <= 255);
  }
});

test('patient ID sharing waits for visible chat and failed metadata exposes only a generic signal', () => {
  const empty = authenticatedPage();
  assert.equal(empty.attributes.length, 0);
  assert.equal(empty.events.length, 0);
  const failed = authenticatedPage({ summary: 'Private summary', handoffError: 'Private backend detail' });
  failed.api.onChatMaximized();
  assert.ok(failed.messages.includes('tawk-handoff-error'));
  assert.doesNotMatch(failed.messages.join('\n'), /Private|summary|backend/);
  assert.ok(failed.messages.includes('tawk-ready'), 'Metadata failure must not destroy the authenticated chat');
});

test('patient ID cannot escape the generated inline script', () => {
  const injected = '</script><script>window.untrusted = true</script> & "quoted"';
  const page = authenticatedPage({ patientId: injected });
  page.api.onChatMaximized();
  assert.equal(page.logins[0].data.name, injected);
  assert.equal(page.attributes[0]['patient-id'], injected);
  assert.equal((page.html.match(/<script\b/gi) || []).length, 1);
  assert.ok(page.html.includes('\\u003c/script>'));
  assert.equal(page.messages.some(message => message.includes(injected)), false);
});

test('support login retains signed account isolation without name, email, booking details or chat transcript', () => {
  const page = authenticatedPage({ name: 'Private Name', email: 'private@example.test', summary: 'Private appointment APT-SECRET' });
  page.api.onChatMaximized();
  assert.deepEqual(page.logins[0].data, { hash: page.identity.hash, userId: page.identity.userId, name: 'PAT-TEST-001' });
  assert.deepEqual(page.attributes, [{ 'patient-id': 'PAT-TEST-001' }]);
  assert.doesNotMatch(page.html, /Private Name|private@example.test|APT-SECRET|conversation-summary/);
  const fallback = authenticatedPage({ patientId: '  ' });
  fallback.api.onChatMaximized();
  assert.equal(fallback.logins[0].data.name, fallback.identity.userId);
  assert.deepEqual(fallback.attributes, [{ 'patient-id': fallback.identity.userId }]);
});

test('staff chat uses the server-signed patient name and email without sharing bot or booking content', () => {
  const identity = { userId: 'patient-test-a', hash: 'c'.repeat(64), name: 'Synthetic Patient', email: 'synthetic@example.test' };
  const page = authenticatedPage({ identity, summary: 'Private appointment APT-SECRET' });
  page.api.onChatMaximized();
  assert.deepEqual(page.logins[0].data, identity);
  assert.deepEqual(page.attributes, [{ 'patient-id': 'PAT-TEST-001' }]);
  assert.doesNotMatch(page.html, /APT-SECRET|conversation-summary/);
  assert.doesNotMatch(page.messages.join('\n'), /synthetic@example.test|Synthetic Patient/);
});
