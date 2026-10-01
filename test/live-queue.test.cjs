const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const nativeWeb = require('react-native-web');

function loadModule(file, overrides = {}, globals = {}) {
  const source = fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(compiled, { exports: module.exports, module, require: name => overrides[name] || (name.endsWith('/theme/typography') ? loadModule('theme/typography.ts') : name.endsWith('/theme/layout') ? loadModule('theme/layout.ts') : require(name)), console, ...globals }, { filename: file });
  return module.exports;
}

function transport(extraGlobals = {}) {
  const requests = [];
  const timers = new Map();
  let timerId = 0;
  class XHR {
    status = 0; readyState = 0; responseText = ''; headers = {};
    constructor() { requests.push(this); }
    open(method, url) { this.method = method; this.url = url; }
    setRequestHeader(key, value) { this.headers[key] = value; }
    send() { this.sent = true; }
    abort() { this.aborted = true; this.onloadend?.(); }
    receive(chunk, status = 200) { this.status = status; this.readyState = 3; this.responseText += chunk; this.onreadystatechange?.(); this.onprogress?.(); }
  }
  const library = loadModule('lib/liveQueue.ts', { './firebase': { alphastarApiBaseUrlCandidates: ['http://primary/api', 'http://fallback/api'] } }, {
    XMLHttpRequest: XHR,
    AbortController,
    setTimeout: (callback, delay) => { const id = ++timerId; timers.set(id, {callback, delay}); return id; },
    clearTimeout: id => timers.delete(id),
    ...extraGlobals,
  });
  return { library, requests, timers, runDelay(delay) { for (const [id, timer] of timers) { if (timer.delay === delay) { timers.delete(id); timer.callback(); return true; } } return false; } };
}

const row = (id, status, isOwn = false) => ({ id, queueNo: '#' + id.padStart(2, '0'), patientName: isOwn ? 'Maria S.' : 'Juan D.', serviceName: 'Complete Laboratory', status, isOwn, position: isOwn ? 1 : null });
function snapshot() {
  const serving = {...row('5', 'serving'), position: 1};
  const next = {...row('6', 'waiting', true), position: 2};
  const waiting = {...row('7', 'waiting'), position: 3};
  return { date: '2026-09-09', serverNow: '2026-09-09T00:00:00Z', entries: [serving, next, waiting], nowServing: [serving], next, waiting: [waiting], ownEntry: next, ownPosition: 2, totalWaiting: 2 };
}

function renderBoard(value, connection = 'live') {
  const {QueueBoard} = loadModule('components/LiveQueue.tsx', {'react-native':nativeWeb, '../lib/liveQueue':{} });
  return renderToStaticMarkup(React.createElement(QueueBoard, {snapshot:value, connection}));
}

function displayedCount(html, name) {
  const match = html.match(new RegExp('<[^>]+data-testid="queue-' + name + '-count"[^>]*>([^<]*)<'));
  return match ? match[1] : null;
}

test('SSE handles fragmented CRLF, Unicode names and consecutive updates', () => {
  const {library} = transport();
  const events = [];
  const parse = library.createQueueEventParser((event, data) => events.push([event, data]));
  const wire = ': heartbeat\r\n\r\nevent: queue\r\ndata: {"name":"José D."}\r\n\r\nevent: queue\ndata: {"position":2}\n\n';
  for (const character of wire) parse(character);
  assert.equal(events.length, 2);
  assert.equal(JSON.parse(events[0][1]).name, 'José D.');
  assert.equal(JSON.parse(events[1][1]).position, 2);
});

test('queue transport is read-only and reacts immediately to pushed positions', () => {
  const {library, requests} = transport();
  const states = [], snapshots = [];
  const stop = library.subscribeToLiveQueue({uid: 'patient', idToken: 'test-token'}, value => snapshots.push(value), value => states.push(value));
  assert.equal(requests[0].method, 'GET');
  assert.equal(requests[0].headers.Authorization, 'Bearer test-token');
  assert.ok(!requests[0].url.includes('test-token'));
  requests[0].receive('event: queue\ndata: ' + JSON.stringify(snapshot()) + '\n\n');
  assert.equal(snapshots.length, 1);
  assert.equal(states.at(-1), 'live');
  const moved = {...snapshot(), ownPosition: 1};
  requests[0].receive('event: queue\ndata: ' + JSON.stringify(moved) + '\n\n');
  assert.equal(snapshots.at(-1).ownPosition, 1);
  stop();
});

test('lost connections clear Live, reconnect, and restore without manual refresh', () => {
  const {library, requests, runDelay} = transport();
  const states = [];
  const stop = library.subscribeToLiveQueue({uid:'patient',idToken:'token'}, () => {}, state => states.push(state));
  requests[0].receive('event: queue\ndata: ' + JSON.stringify(snapshot()) + '\n\n');
  requests[0].onerror();
  assert.equal(states.at(-1), 'reconnecting');
  assert.ok(requests[0].aborted);
  assert.ok(runDelay(1000));
  assert.match(requests[1].url, /fallback/);
  requests[1].receive('event: queue\ndata: ' + JSON.stringify(snapshot()) + '\n\n');
  assert.equal(states.at(-1), 'live');
  stop();
});

test('queue shows read-only snapshots while the live stream is still connecting', async () => {
  const polled = [];
  const {library, requests} = transport({fetch: async (url, options) => {
    polled.push({url, options});
    return {ok: true, status: 200, json: async () => snapshot()};
  }});
  const states = [], snapshots = [];
  const stop = library.subscribeToLiveQueue({uid:'patient', idToken:'test-token'}, value => snapshots.push(value), state => states.push(state));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(requests[0].url, 'http://primary/api/queue/stream');
  assert.equal(polled[0].url, 'http://primary/api/queue/live');
  assert.equal(polled[0].options.headers.Authorization, 'Bearer test-token');
  assert.equal(states.at(-1), 'polling');
  assert.equal(snapshots.length, 1);
  requests[0].receive('event: queue\ndata: ' + JSON.stringify(snapshot()) + '\n\n');
  assert.equal(states.at(-1), 'live');
  stop();
});

test('an unconfigured release does not loop on localhost', () => {
  let opened = false;
  const library = loadModule('lib/liveQueue.ts', { './firebase': { alphastarApiBaseUrlCandidates: [] } }, {
    XMLHttpRequest: class { constructor() { opened = true; } },
    clearTimeout,
  });
  const states = [];
  const stop = library.subscribeToLiveQueue({uid:'patient', idToken:'test-token'}, () => {}, state => states.push(state));
  assert.equal(opened, false);
  assert.deepEqual(states, ['unavailable']);
  stop();
});

test('permission failure stops retrying until session changes; cleanup cancels work', () => {
  const {library, requests, timers} = transport();
  const states = [];
  const stop = library.subscribeToLiveQueue({uid:'patient',idToken:'token'}, () => assert.fail('No snapshot expected'), state => states.push(state));
  requests[0].receive('', 403);
  assert.equal(states.at(-1), 'expired');
  assert.equal(timers.size, 0);
  stop();
  requests[0].receive('event: queue\ndata: ' + JSON.stringify(snapshot()) + '\n\n');
  assert.equal(timers.size, 0);
});

test('quiet broken streams become reconnecting; malformed entries are rejected', () => {
  const {library, requests, runDelay} = transport();
  const states = [];
  const stop = library.subscribeToLiveQueue({uid:'patient',idToken:'token'}, () => {}, state => states.push(state));
  requests[0].receive('event: queue\ndata: ' + JSON.stringify(snapshot()) + '\n\n');
  assert.ok(runDelay(45000));
  assert.equal(states.at(-1), 'reconnecting');
  assert.equal(library.isQueueSnapshot({...snapshot(), entries:[{}]}), false);
  for (const totalWaiting of [undefined, -1, 1.5, '2', NaN, Infinity]) {
    assert.equal(library.isQueueSnapshot({...snapshot(), totalWaiting}), false, `Invalid waiting count: ${totalWaiting}`);
  }
  assert.equal(library.isQueueSnapshot({...snapshot(), totalWaiting:0}), true);
  stop();
});

test('patient queue renders masked tickets and position with no mutation controls', () => {
  const {QueueBoard} = loadModule('components/LiveQueue.tsx', {'react-native':nativeWeb, '../lib/liveQueue':{} });
  const html = renderToStaticMarkup(React.createElement(QueueBoard, {snapshot:snapshot(),connection:'live'}));
  for (const text of ['Now serving', 'Next', 'Also waiting', '#05', '#06', '#07', 'Maria S.', 'Juan D.', 'Position 2']) assert.ok(html.includes(text), text);
  assert.equal(displayedCount(html, 'waiting'), '2', 'The Next ticket is included exactly once');
  assert.equal(displayedCount(html, 'serving'), '1');
  assert.equal(displayedCount(html, 'ahead'), '1 patient ahead of you');
  assert.ok(html.includes('Patients waiting'));
  assert.ok(!/<button|role="button"|<input|<select|<textarea/.test(html));
  assert.equal((html.match(/#06/g) || []).length, 2, 'Own summary and Next; no duplicate in Waiting');
});

test('patient queue lists every active service with its destination', () => {
  const first = {...row('5', 'serving'), floor: '2nd Floor', room: 'Room 101'};
  const second = {...row('8', 'serving'), floor: '3rd Floor', room: 'X-Ray Room'};
  const value = {...snapshot(), entries: [first, second], nowServing: [first, second], next: null, waiting: [], ownEntry: null, ownPosition: null, totalWaiting: 0};
  const html = renderBoard(value);
  for (const text of ['Now serving (2)', '#05', '#08', '2nd Floor', 'Room 101', '3rd Floor', 'X-Ray Room']) assert.ok(html.includes(text), text);
});

test('empty and disconnected views do not claim an active live queue', () => {
  const {QueueBoard} = loadModule('components/LiveQueue.tsx', {'react-native':nativeWeb, '../lib/liveQueue':{} });
  const html = renderToStaticMarkup(React.createElement(QueueBoard, {snapshot:snapshot(),connection:'reconnecting'}));
  assert.ok(html.includes('Showing the last update'));
  assert.equal(displayedCount(html, 'waiting'), '2', 'Reconnect retains the last confirmed count');
  assert.equal(displayedCount(html, 'ahead'), '1 patient ahead of you');
  const empty = {...snapshot(),entries:[],nowServing:[],next:null,waiting:[],ownEntry:null,ownPosition:null,totalWaiting:0};
  const emptyHtml = renderToStaticMarkup(React.createElement(QueueBoard, {snapshot:empty,connection:'live'}));
  assert.ok(emptyHtml.includes('No queue number yet'));
  assert.ok(emptyHtml.includes('No patients are waiting'));
  assert.equal(displayedCount(emptyHtml, 'waiting'), '0');
  assert.equal(displayedCount(emptyHtml, 'serving'), '0');
  assert.equal(displayedCount(emptyHtml, 'ahead'), null);
});

test('pushed staff queue changes update rendered totals and patients ahead', () => {
  const {liveSnapshot} = require('../backend/src/queue-routes').__test;
  const {library, requests} = transport();
  const {QueueBoard} = loadModule('components/LiveQueue.tsx', {'react-native':nativeWeb, '../lib/liveQueue':{} });
  const queueEntries = {};
  const add = (id, status, isOwn = false) => {
    queueEntries[id] = {queueNo:`#${id}`, status, sequence:Number(id), queueDate:'2026-09-09', userId:isOwn ? 'patient' : `patient-${id}`, patientName:isOwn ? 'Maria Santos' : 'Juan Dela Cruz'};
  };
  add('5', 'serving');
  add('6', 'called');
  add('7', 'waiting');
  add('8', 'waiting', true);
  add('9', 'completed');
  add('10', 'skipped');
  let html = '';
  const stop = library.subscribeToLiveQueue({uid:'patient', idToken:'token'}, value => {
    html = renderToStaticMarkup(React.createElement(QueueBoard, {snapshot:value, connection:'live'}));
  }, () => {});
  const pushAndCheck = (message, waiting, serving, ahead) => {
    const value = liveSnapshot({queueEntries}, 'patient', Date.parse('2026-09-09T00:00:00Z'));
    requests[0].receive('event: queue\ndata: ' + JSON.stringify(value) + '\n\n');
    assert.equal(displayedCount(html, 'waiting'), String(waiting), `${message}: waiting`);
    assert.equal(displayedCount(html, 'serving'), String(serving), `${message}: serving`);
    assert.equal(displayedCount(html, 'ahead'), ahead, `${message}: ahead`);
    assert.ok(html.includes(waiting === 1 ? 'Patient waiting' : 'Patients waiting'), `${message}: waiting label`);
  };
  try {
    pushAndCheck('Called and Next count once; served, completed, and skipped tickets are excluded', 3, 1, '3 patients ahead of you');
    add('11', 'waiting');
    pushAndCheck('A new waiting patient increases the total', 4, 1, '3 patients ahead of you');
    queueEntries['6'].status = 'serving';
    pushAndCheck('Starting service moves a patient between totals', 3, 2, '3 patients ahead of you');
    queueEntries['5'].status = 'completed';
    pushAndCheck('Completion decreases serving and patients ahead', 3, 1, '2 patients ahead of you');
    queueEntries['7'].status = 'skipped';
    pushAndCheck('Skipping decreases waiting and patients ahead', 2, 1, '1 patient ahead of you');
    queueEntries['6'].status = 'removed';
    pushAndCheck('Removing the last patient ahead makes the own ticket first', 2, 0, 'No patients ahead of you.');
    queueEntries['8'].status = 'called';
    pushAndCheck('Called own tickets retain their ahead count', 2, 0, 'No patients ahead of you.');
    assert.ok(html.includes('Please proceed to the clinic desk'));
    queueEntries['11'].status = 'removed';
    pushAndCheck('Removing a waiting patient updates the singular total', 1, 0, 'No patients ahead of you.');
    queueEntries['8'].status = 'serving';
    pushAndCheck('Own service hides the ahead count', 0, 1, null);
    queueEntries['8'].status = 'completed';
    pushAndCheck('Own completion clears the serving total', 0, 0, null);
    assert.ok(html.includes('Your visit is complete'));
  } finally {
    stop();
  }
});

test('no own ticket or unknown position never implies zero patients ahead', () => {
  const base = snapshot();
  const noOwn = {...base, ownEntry:null, ownPosition:null};
  const noOwnHtml = renderBoard(noOwn);
  assert.equal(displayedCount(noOwnHtml, 'waiting'), '2');
  assert.equal(displayedCount(noOwnHtml, 'ahead'), null);
  assert.ok(noOwnHtml.includes('No queue number yet'));
  const unknownPositionHtml = renderBoard({...base, ownPosition:null});
  assert.equal(displayedCount(unknownPositionHtml, 'ahead'), null);
  for (const connection of ['connecting', 'reconnecting', 'paused', 'expired']) {
    const html = renderBoard(null, connection);
    for (const name of ['waiting', 'serving', 'ahead']) assert.equal(displayedCount(html, name), null, `${connection}: ${name}`);
    assert.ok(!html.includes('No patients ahead of you'));
  }
});

test('skipped own tickets show their status without an ahead count', () => {
  const own = {...row('6', 'skipped', true), position:null};
  const html = renderBoard({...snapshot(), entries:[own], nowServing:[], next:null, waiting:[], ownEntry:own, ownPosition:null, totalWaiting:0});
  assert.equal(displayedCount(html, 'ahead'), null);
  assert.equal(displayedCount(html, 'waiting'), '0');
  assert.equal(displayedCount(html, 'serving'), '0');
  assert.ok(html.includes('Your number was skipped'));
});

test('an active patient sees the configured floor and room only in queue guidance', () => {
  const own = {...row('6', 'waiting', true), floor:'2nd Floor', room:'X-Ray Room', department:'Radiology'};
  const html = renderBoard({...snapshot(), entries:[own], nowServing:[], next:own, waiting:[own], ownEntry:own, ownPosition:1, totalWaiting:1});
  assert.ok(html.includes('YOUR DESTINATION'));
  assert.ok(html.includes('2nd Floor – X-Ray Room'));
  assert.ok(html.includes('when your queue number is called.'));
});
