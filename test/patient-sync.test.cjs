const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, overrides = {}, globals = {}) {
  const source = fs.readFileSync(path.join(__dirname, '../src/lib', file), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(compiled, { module, exports: module.exports, require: (name) => overrides[name] || require(name), console, process: { env: {} }, URLSearchParams, ...globals }, { filename: file });
  return module.exports;
}

function runtime() {
  const timers = new Map();
  const requests = [];
  let sequence = 0;
  class XHR {
    status = 0; readyState = 0; responseText = ''; headers = {};
    constructor() { requests.push(this); }
    open(method, url) { this.method = method; this.url = url; }
    setRequestHeader(key, value) { this.headers[key] = value; }
    send() {}
    abort() { this.aborted = true; this.onloadend?.(); }
    receive(chunk, status = 200) { this.status = status; this.readyState = 3; this.responseText += chunk; this.onreadystatechange?.(); this.onprogress?.(); }
  }
  const globals = { XMLHttpRequest: XHR, setTimeout: (fn, delay) => { const id = ++sequence; timers.set(id, { fn, delay }); return id; }, clearTimeout: (id) => timers.delete(id) };
  const firebase = { alphastarApiBaseUrlCandidates: ['http://primary/api', 'http://fallback/api'] };
  const queue = load('liveQueue.ts', { './firebase': firebase }, globals);
  const api = load('patientSync.ts', { './firebase': firebase, './liveQueue': queue }, globals);
  return { api, requests, timers, run(delay) { for (const [id, value] of timers) if (value.delay === delay) { timers.delete(id); value.fn(); return true; } return false; } };
}

test('one mobile stream receives fragmented updates for multiple collections using a Bearer header', () => {
  const r = runtime();
  let changes = 0;
  const stop = r.api.subscribeToPatientChanges({ uid: 'patient', idToken: 'private-token' }, () => changes++);
  assert.equal(r.requests.length, 1);
  assert.equal(r.requests[0].headers.Authorization, 'Bearer private-token');
  assert.equal(r.requests[0].url.includes('private-token'), false);
  r.requests[0].receive('event: change\r\ndata: {"paths":["appointments",');
  assert.equal(changes, 0);
  r.requests[0].receive('"patientProfiles"]}\r\n\r\n');
  assert.equal(changes, 1);
  r.requests[0].receive('event: heartbeat\ndata: {}\n\n');
  assert.equal(changes, 1);
  stop();
  assert.equal(r.requests[0].aborted, true);
  assert.equal(r.timers.size, 0);
});

test('closed and silent mobile streams reconnect with backoff and stop cleans pending retries', () => {
  const r = runtime();
  const stop = r.api.subscribeToPatientChanges({ idToken: 'token' }, () => {});
  r.requests[0].onloadend();
  assert.equal(r.requests.length, 1);
  assert.equal(r.run(1000), true);
  assert.equal(r.requests.length, 2);
  assert.match(r.requests[1].url, /fallback/);
  assert.equal(r.run(30000), true);
  assert.equal(r.requests[1].aborted, true);
  stop();
  assert.equal(r.timers.size, 0);
});

test('HTTP and streamed auth failures reach session recovery without stale-token reconnect loops', () => {
  for (const streamed of [false, true]) {
    const r = runtime();
    const errors = [];
    const stop = r.api.subscribeToPatientChanges({ idToken: 'token' }, () => assert.fail('not a data change'), (error) => errors.push(error));
    if (streamed) r.requests[0].receive('event: error\ndata: {"code":"SYNC_FORBIDDEN","error":"Inactive"}\n\n');
    else r.requests[0].receive('', 401);
    assert.equal(errors[0].status, streamed ? 403 : 401);
    assert.equal(r.requests[0].aborted, true);
    assert.equal(r.timers.size, 0);
    stop();
  }
});

test('refresh coordinator coalesces event bursts but fetches again after in-flight changes', async () => {
  const r = runtime();
  const coordinator = r.api.createRefreshCoordinator();
  let release;
  const calls = [];
  const pending = coordinator.request(async (current) => { calls.push('first'); await new Promise(resolve => { release = resolve; }); assert.equal(current(), true); });
  await Promise.resolve();
  coordinator.request(async () => calls.push('superseded'));
  coordinator.request(async () => calls.push('latest'));
  release();
  await pending;
  assert.deepEqual(calls, ['first', 'latest']);
});

test('logout invalidation prevents a late request from saving state or blocking another account', async () => {
  const r = runtime();
  const coordinator = r.api.createRefreshCoordinator();
  let release;
  const writes = [];
  const old = coordinator.request(async (current) => { await new Promise(resolve => { release = resolve; }); if (current()) writes.push('old account'); });
  await Promise.resolve();
  coordinator.invalidate();
  await coordinator.request(async (current) => { if (current()) writes.push('new account'); });
  release();
  await old;
  assert.deepEqual(writes, ['new account']);
});

test('persistent cache writes and logout removal finish in order and remain account scoped', async () => {
  const stored = new Map();
  const calls = [];
  let release;
  const storage = {
    getItem: async (key) => stored.get(key) || null,
    setItem: async (key, value) => { calls.push('write'); await new Promise(resolve => { release = resolve; }); stored.set(key, value); },
    removeItem: async (key) => { calls.push('remove'); stored.delete(key); },
  };
  const cache = load('cache.ts', { '@react-native-async-storage/async-storage': storage });
  const key = cache.patientDataCacheKey('patient-one');
  assert.notEqual(key, cache.patientDataCacheKey('patient-two'));
  const writing = cache.writeCache(key, { profile: 'one' });
  const removing = cache.removeCache(key);
  await new Promise(setImmediate);
  assert.deepEqual(calls, ['write']);
  release();
  await Promise.all([writing, removing]);
  assert.deepEqual(calls, ['write', 'remove']);
  assert.equal(await cache.readCache(key), null);
});

function patientApi() {
  const root = { users: { patient: { role: 'patient', fullName: 'Account name', accountStatus: 'active' } }, patientProfiles: { patient: { userId: 'patient', fullName: 'Shared desktop name' } }, appointments: { appointment: { id: 'appointment', userId: 'patient', status: 'pending' } } };
  const cache = new Map();
  const failed = new Set();
  const requests = [];
  const warnings = [];
  const timers = new Map();
  const firestore = { byUserId: [], byPatientUserId: [], profile: { fullName: 'Old Firestore name', allergies: 'Legacy field' } };
  let now = Date.parse('2026-09-10T00:00:00Z');
  let sequence = 0;
  class VirtualDate extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  function firestoreDocument(value, collection, uid) {
    return {
      name: `projects/test/databases/(default)/documents/${collection}/${value.id || uid}`,
      fields: Object.fromEntries(Object.entries(value).map(([key, field]) => [key,
        field === null ? { nullValue: 'NULL_VALUE' } :
          typeof field === 'boolean' ? { booleanValue: field } :
            typeof field === 'number' ? { doubleValue: field } : { stringValue: field }])),
    };
  }
  function response(value, status = 200) {
    return { ok: status >= 200 && status < 300, status, json: async () => structuredClone(value) };
  }
  const booking = {
    bookingRequest: async (_session, requestPath, body) => {
      const request = {
        url: new URL(`http://api.test/api${requestPath}`),
        options: { method: body === undefined ? 'GET' : 'POST', body },
      };
      requests.push(request);
      if (failed.has(requestPath.replace(/^\//, ''))) {
        throw Object.assign(new Error('Network failure'), { status: 503 });
      }
      return { ok: true };
    },
  };
  const api = load('api.ts', {
    './booking': booking, './patientSync': { subscribeToPatientChanges() {} },
    './registrationPhone': load('registrationPhone.ts'),
    './cache': { patientDataCacheKey: uid => uid, readCache: async key => structuredClone(cache.get(key) || null), writeCache: async (key, value) => cache.set(key, structuredClone(value)) },
    './firebase': { firebaseConfig: { databaseURL: 'https://database.test', projectId: 'test' }, alphastarApiBaseUrl: 'http://api.test/api', alphastarApiBaseUrlCandidates: ['http://api.test/api'] },
  }, {
    AbortController, Date: VirtualDate, Error, TypeError,
    console: { ...console, warn: (...args) => warnings.push(args) },
    setTimeout: (fn, delay) => { const id = ++sequence; timers.set(id, { fn, due: now + delay }); return id; },
    clearTimeout: id => timers.delete(id),
    fetch: async (rawUrl, options = {}) => {
      const url = new URL(rawUrl);
      const request = { url, options };
      requests.push(request);
      if (url.host === 'firestore.googleapis.com') {
        const filter = url.pathname.endsWith(':runQuery') ? JSON.parse(options.body).structuredQuery.where.fieldFilter : null;
        request.source = filter ? (filter.field.fieldPath === 'userId' ? 'byUserId' : 'byPatientUserId') : 'profile';
        const uid = filter ? filter.value.stringValue : url.pathname.split('/').at(-1);
        const setting = typeof firestore[request.source] === 'function' ? firestore[request.source](uid) : firestore[request.source];
        if (setting === 'timeout') {
          return new Promise((resolve, reject) => {
            const abort = () => reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
            if (options.signal?.aborted) abort();
            else options.signal?.addEventListener('abort', abort, { once: true });
          });
        }
        if (setting instanceof Error) throw setting;
        if (setting?.status) return response({ error: { message: setting.message || 'Firestore request failed', status: setting.code || 'UNAVAILABLE' } }, setting.status);
        return response(filter ? setting.map(row => ({ document: firestoreDocument(row, 'appointments', uid) })) :
          firestoreDocument(setting || {}, 'patientProfiles', uid));
      }
      const key = url.pathname.slice(1).replace(/\.json$/, '');
      if (failed.has(key)) return response({ error: 'Network failure' }, 503);
      let value = key.split('/').reduce((parent, part) => parent?.[part], root) || null;
      if (value && url.searchParams.has('equalTo')) {
        const field = JSON.parse(url.searchParams.get('orderBy'));
        const equalTo = JSON.parse(url.searchParams.get('equalTo'));
        value = Object.fromEntries(Object.entries(value).filter(([, row]) => row[field] === equalTo));
      }
      return response(value);
    },
  });
  return {
    api, root, cache, failed, requests, warnings, timers, firestore,
    session: { uid: 'patient', idToken: 'token', email: 'patient@example.test', refreshToken: 'refresh' },
    count(source) { return requests.filter(request => request.source === source).length; },
    async advance(ms) {
      now += ms;
      for (const [id, timer] of timers) if (timer.due <= now) { timers.delete(id); timer.fn(); }
      await new Promise(setImmediate);
    },
  };
}

function appointmentIds(result) {
  return Array.from(result.appointments, row => row.id).sort();
}

test('logout/cleared app storage restores saved account information from Firebase, without another patient\'s records', async () => {
  const r = patientApi();
  Object.assign(r.root.patientProfiles.patient, {
    address: 'Saved address', village: 'Saved Village', birthDate: '1990-01-02', allergies: 'Saved allergies',
    profilePhotoUrl: 'https://photos.example.test/patient.jpg', patientNumber: 'KEEP-123',
  });
  r.root.medicalRecords = {
    smpe: { userId: 'patient', recordedAt: '2026-09-01', medicalHistory: { asthma: 'yes' }, medicalHistoryDetails: { asthma: 'Saved detail' } },
    other: { userId: 'other-patient', privateDetail: 'Not this account' },
  };
  r.root.notifications = { notice: { userId: 'patient', message: 'Saved notice' } };
  r.root.payments = { paid: { userId: 'patient', status: 'paid' } };
  r.root.queueEntries = { ticket: { userId: 'patient', queueNumber: 12 } };
  const before = await r.api.loadPatientData(r.session);
  const cloudBefore = JSON.stringify(r.root);
  r.cache.clear(); // Logout/uninstall removes phone-only storage, not Firebase.
  assert.equal(await r.api.loadCachedPatientData(r.session), null);
  const restored = await r.api.loadPatientData({ ...r.session, idToken: 'new-login-token' });
  assert.deepEqual(restored.profile, before.profile);
  for (const collection of ['appointments', 'records', 'notifications', 'payments', 'queue']) {
    assert.deepEqual(restored[collection], before[collection], collection);
  }
  assert.equal(restored.records.length, 1);
  assert.equal(restored.records[0].medicalHistoryDetails.asthma, 'Saved detail');
  assert.equal(JSON.stringify(r.root), cloudBefore);
});

test('mobile refresh prefers the shared profile and saves a complete account-specific snapshot', async () => {
  const r = patientApi();
  const result = await r.api.loadPatientData(r.session);
  assert.equal(result.profile.fullName, 'Shared desktop name');
  assert.equal(result.profile.allergies, undefined);
  assert.equal(result.appointments.length, 1);
  assert.equal(r.cache.get('patient').appointments.length, 1);
  const cached = await r.api.loadCachedPatientData(r.session);
  assert.equal(cached.isCached, true);
  assert.equal(cached.profile.fullName, 'Shared desktop name');
});

test('authenticator notice acknowledgment is a partial own-profile boolean patch and survives a fresh data load', async () => {
  const r = patientApi();
  await r.api.updateProfile(r.session, { authenticatorNoticeSeen: true });
  const request = r.requests.find(item => item.url.host === 'database.test' && item.options.method === 'PATCH');
  assert.ok(request); assert.equal(request.url.pathname, '/patientProfiles/patient.json');
  const body = JSON.parse(request.options.body);
  assert.deepEqual(Object.keys(body).sort(), ['authenticatorNoticeSeen', 'updatedAt', 'userId']);
  assert.equal(body.authenticatorNoticeSeen, true); assert.equal(body.userId, r.session.uid);
  assert.equal(r.root.patientProfiles.patient.fullName, 'Shared desktop name', 'Acknowledging a notice does not replace saved profile fields');
  r.root.patientProfiles.patient.authenticatorNoticeSeen = true;
  const refreshed = await r.api.loadPatientData(r.session);
  assert.equal(refreshed.profile.authenticatorNoticeSeen, true);
  assert.equal((await r.api.loadCachedPatientData(r.session)).profile.authenticatorNoticeSeen, true);
});

test('mobile profile keeps the account name when the patient profile mirror is missing or blank', async () => {
  const r = patientApi();
  r.root.users.patient.fullName = 'Saved Account Name';
  delete r.root.patientProfiles.patient;

  const missingProfile = await r.api.loadPatientData(r.session);
  assert.equal(missingProfile.profile.fullName, 'Saved Account Name');
  assert.equal(missingProfile.profile.email, r.session.email);
  assert.equal(missingProfile.profile.userId, r.session.uid);

  r.root.patientProfiles.patient = { userId: r.session.uid, fullName: '   ' };
  const blankName = await r.api.loadPatientData(r.session);
  assert.equal(blankName.profile.fullName, 'Saved Account Name');
});

test('partial collection failure and late account responses cannot replace the last valid cache', async () => {
  const r = patientApi();
  await r.api.loadPatientData(r.session);
  const original = structuredClone(r.cache.get('patient'));
  r.failed.add('appointments');
  await assert.rejects(r.api.loadPatientData(r.session), /Network failure/);
  assert.deepEqual(r.cache.get('patient'), original);
  r.failed.clear();
  r.root.patientProfiles.patient.fullName = 'Late result';
  await r.api.loadPatientData(r.session, () => false);
  assert.deepEqual(r.cache.get('patient'), original);
});

test('failed booking-API reschedule requests reject and inactive accounts never cache a live snapshot', async () => {
  const r = patientApi();
  r.failed.add('booking/appointments/appointment/reschedule');
  await assert.rejects(r.api.requestReschedule(r.session, 'appointment', '2026-09-12T01:00:00Z'), /Network failure/);
  assert.equal(r.requests.at(-1).url.pathname, '/api/booking/appointments/appointment/reschedule');
  assert.equal(r.requests.filter(request => request.url.host === 'firestore.googleapis.com').length, 0);
  r.root.users.patient.accountStatus = 'inactive';
  await assert.rejects(r.api.loadPatientData(r.session), { code: 'SESSION_INACTIVE', status: 403 });
  assert.equal(r.cache.size, 0);
});

test('mobile uses the RTDB record key even when an appointment has an older embedded ID', async () => {
  const r = patientApi();
  r.root.appointments = {
    rtdb_push_record_42: {
      id: 'embedded_client_id',
      appointmentNumber: 'APT-ALIAS-42',
      ref: 'APT-ALIAS-42',
      status: 'pending',
      userId: 'patient',
    },
  };

  const result = await r.api.loadPatientData(r.session);
  assert.deepEqual(appointmentIds(result), ['rtdb_push_record_42']);
  assert.equal(result.appointments[0].recordKey, 'rtdb_push_record_42');

  await r.api.requestReschedule(r.session, 'APT-ALIAS-42', '2026-09-12T01:00:00Z');
  assert.equal(
    r.requests.at(-1).url.pathname,
    '/api/booking/appointments/rtdb_push_record_42/reschedule',
  );
  await r.api.cancelAppointment(r.session, 'embedded_client_id', 'Changed plan');
  assert.equal(
    r.requests.at(-1).url.pathname,
    '/api/booking/appointments/rtdb_push_record_42/cancel',
  );
});

test('patient-only RTDB appointment records are shown when they use patientUserId', async () => {
  const r = patientApi();
  r.root.appointments = {
    old_rtdb_record: { id: 'embedded_old_id', patientUserId: 'patient', status: 'pending' },
  };

  const result = await r.api.loadPatientData(r.session);
  assert.deepEqual(appointmentIds(result), ['old_rtdb_record']);
  assert.equal(result.appointments[0].recordKey, 'old_rtdb_record');
});

test('disabled or stale Firestore data cannot reappear in a mobile schedule', async () => {
  const r = patientApi();
  r.firestore.byUserId = r.firestore.byPatientUserId = r.firestore.profile = {
    status: 403,
    code: 'PERMISSION_DENIED',
  };

  const result = await r.api.loadPatientData(r.session);
  assert.deepEqual(appointmentIds(result), ['appointment']);
  assert.equal(result.profile.allergies, undefined);
  assert.equal(result.sharedAppointmentsStale, false);
  assert.equal(r.requests.filter(request => request.url.host === 'firestore.googleapis.com').length, 0);
  assert.equal(r.cache.get('patient').legacyFirestore, undefined);
});

test('a stale cached appointment is not sent to the booking backend', async () => {
  const r = patientApi();
  delete r.root.appointments.appointment;

  await assert.rejects(
    r.api.requestReschedule(r.session, 'appointment', '2026-09-12T01:00:00Z'),
    error => {
      assert.equal(r.api.isStaleAppointmentError(error), true);
      assert.match(error.message, /no longer in your live schedule/i);
      return true;
    },
  );
  assert.equal(
    r.requests.some(request => request.url.pathname.includes('/booking/appointments/')),
    false,
  );
});
