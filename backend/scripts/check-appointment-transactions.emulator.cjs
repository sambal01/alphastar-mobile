// Integration regression: real Firebase SDK, isolated local emulator, fake patients.
// Start the RTDB emulator on 127.0.0.1:9019, then run this script with either
// backend directory as its optional first argument. It cannot target production.
const assert = require('node:assert/strict');
const path = require('node:path');
const { createRequire } = require('node:module');
const { once } = require('node:events');

const backend = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const fromBackend = createRequire(path.join(backend, 'package.json'));
const { initializeApp, deleteApp } = fromBackend('firebase-admin/app');
const { getDatabase } = fromBackend('firebase-admin/database');
const express = fromBackend('express');
const { registerBookingRoutes } = fromBackend('./src/scheduling-routes');
const { registerQueueRoutes } = fromBackend('./src/queue-routes');
const namespace = 'demo-alphastar-appointment-transactions';
const emulatorHost = '127.0.0.1:9019';
process.env.FIREBASE_DATABASE_EMULATOR_HOST = emulatorHost;
const now = Date.parse('2026-09-16T08:00:00+08:00');

async function emulator(method = 'GET', value) {
  const response = await fetch(`http://${emulatorHost}/.json?ns=${namespace}`, {
    method,
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: value === undefined ? undefined : JSON.stringify(value),
  });
  assert.equal(response.status, 200);
  return response.json();
}

function seed() {
  const appointment = (id, status) => ({
    id, userId: 'patient', patientUserId: 'patient', patientName: 'Synthetic Patient',
    serviceName: 'Anti-Rabies Vaccine', status, appointmentStatus: status,
    scheduledAt: '2026-09-16T09:00:00+08:00',
    appointmentDate: '2026-09-16', startTime: '09:00', endTime: '10:00',
    destinationFloor: '1st Floor', destinationRoom: 'Room 101',
  });
  return {
    users: { staff: { role: 'staff', accountStatus: 'active' }, patient: { role: 'patient', accountStatus: 'active' } },
    appointments: { to_cancel: appointment('to_cancel', 'pending'), to_complete: appointment('to_complete', 'in_progress'), to_approve: appointment('to_approve', 'pending') },
    queueEntries: { active_queue: { id: 'active_queue', appointmentId: 'to_complete', userId: 'patient', status: 'in_service', queueDate: '2026-09-16', queueNo: 'A-001' } },
    sentinel: { untouched: true },
  };
}

let sequence = 0;
async function coldBackend(action) {
  const app = initializeApp({
    projectId: namespace,
    databaseURL: `https://${namespace}.firebaseio.com`,
    credential: { getAccessToken: async () => ({ access_token: 'owner', expires_in: 3600 }) },
  }, `cold-transaction-${++sequence}`);
  const http = express();
  http.use(express.json());
  const options = {
    getFirebaseApp: () => app, getDatabase,
    getAuth: () => ({ verifyIdToken: async uid => ({ uid }) }),
    now: () => now,
  };
  registerBookingRoutes(http, options);
  registerQueueRoutes(http, options);
  const server = http.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const request = async (route, body, actor = 'staff', method = 'PATCH') => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api${route}`, {
      method, headers: { Authorization: `Bearer ${actor}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
  try { await action(request, getDatabase(app)); }
  finally { await new Promise(resolve => server.close(resolve)); await deleteApp(app); }
}

(async () => {
  await emulator('PUT', seed());
  await coldBackend(async (_request, database) => {
    assert.ok((await database.ref().get()).val().appointments.to_cancel);
    let initialValue;
    const transaction = await database.ref().transaction(value => { initialValue = value; return undefined; });
    assert.equal(transaction.committed, false);
    assert.equal(initialValue, null, 'Reproduces the real SDK cache gap after a one-shot get');
  });
  console.log('PASS reproduced empty transaction cache after a successful database read');

  for (const [id, status] of [['to_cancel', 'cancelled'], ['to_complete', 'completed']]) {
    await coldBackend(async request => {
      const response = await request(`/staff/appointments/${id}/decision`, { status, reason: 'Emulator regression' });
      assert.equal(response.status, 200, JSON.stringify(response.body));
      assert.equal(response.body.appointment.status, status);
      const saved = await emulator();
      assert.equal(saved.appointments[id].status, status);
      if (id === 'to_complete') assert.equal(saved.queueEntries.active_queue.status, 'done');
      assert.equal(saved.sentinel.untouched, true);
    });
    console.log(`PASS staff ${status} with a fresh SDK cache; appointment and queue persisted`);
  }

  await coldBackend(async request => {
    const response = await request('/staff/appointments/to_approve/decision', {
      status: 'approved', destinationFloor: '2nd Floor', destinationRoom: 'Room 202',
    });
    assert.equal(response.status, 200, JSON.stringify(response.body));
    const saved = await emulator();
    assert.equal(saved.appointments.to_approve.status, 'approved');
    assert.ok(Object.values(saved.queueEntries).some(row => row.appointmentId === 'to_approve'));
  });
  console.log('PASS staff approval creates the linked queue from a fresh SDK cache');

  await coldBackend(async request => {
    const response = await request('/staff/queue/active_queue', { status: 'skipped' });
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.equal((await emulator()).queueEntries.active_queue.status, 'skipped');
  });
  console.log('PASS queue update with a fresh SDK cache');

  await coldBackend(async request => {
    const before = await emulator();
    const response = await request('/staff/appointments/actually_missing/decision', { status: 'cancelled' });
    assert.equal(response.status, 404);
    assert.equal(response.body.code, 'APPOINTMENT_NOT_FOUND');
    assert.deepEqual(await emulator(), before);
    const forbidden = await request('/staff/appointments/to_approve/decision', { status: 'completed' }, 'patient');
    assert.equal(forbidden.status, 403);
    assert.deepEqual(await emulator(), before);
  });
  console.log('PASS genuine missing records and patient staff-actions remain rejected without writes');
  console.log(`Appointment transaction emulator checks passed: ${backend}`);
})().catch(error => { console.error(error); process.exitCode = 1; });
