'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const proof = require('../backend/test/helpers/school-id');

const { outputText } = ts.transpileModule(fs.readFileSync('src/lib/api.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const session = { uid: 'synthetic', idToken: 'synthetic-token' };
const render = 'https://clinic-test.onrender.com/api';
const local = 'http://localhost:4000/api';
const mape = { examinationType: 'mape' };
const smape = { examinationType: 'smape', schoolIdPhoto: proof };

function setup(responses, candidates = [render]) {
  const calls = [];
  const timeouts = [];
  const exports = {};
  vm.runInNewContext(outputText, {
    exports,
    Error,
    TypeError,
    AbortController,
    require: name => name === './firebase' ? { alphastarApiBaseUrlCandidates: candidates } : {},
    setTimeout(callback, ms) {
      timeouts.push(ms);
      return setTimeout(callback, ms);
    },
    clearTimeout,
    fetch: async (url, options) => {
      const { method = 'GET', headers, body } = options;
      calls.push({ url, method, headers, body: body && JSON.parse(body) });
      assert.ok(responses.length, 'Unexpected request');
      const response = responses.shift();
      if (response instanceof Error) throw response;
      return {
        status: response.status || 200,
        ok: (response.status || 200) < 400,
        json: async () => response.json,
      };
    },
  });
  return { calls, timeouts, submit: input => exports.submitPatientMedicalRecord(session, input) };
}

test('a backend without school-ID support cannot silently accept a student form and discard its proof', async () => {
  const f = setup([{ json: { medicalRecordTypes: ['smape', 'mape'] } }]);
  await assert.rejects(() => f.submit(smape), /backend needs an update for school-ID attachments/);
  assert.deepEqual(f.calls.map(call => call.url), [render + '/ready']);
});

test('an absent student proof is rejected locally and a capable backend receives the exact attachment', async () => {
  const f = setup([
    { json: { medicalFormAttachments: ['patient-photo', 'school-id'], booking: false } },
    { status: 201, json: { record: { id: 'saved', userId: session.uid, ...smape } } },
  ]);
  await assert.rejects(() => f.submit({ examinationType: 'smape' }), /Attach your school ID/);
  assert.equal(f.calls.length, 0);
  const record = await f.submit(smape);
  assert.equal(record.schoolIdPhoto, proof);
  assert.deepEqual(f.calls.map(call => [call.method, call.url]), [
    ['GET', render + '/ready'],
    ['POST', render + '/patient/medical-records'],
  ]);
  assert.ok(f.timeouts.every(timeout => timeout > 21_000), 'Render may take longer than the old booking timeout to wake up');
  assert.equal(f.calls[0].headers.Authorization, undefined);
  assert.equal(f.calls[1].headers.Authorization, 'Bearer ' + session.idToken);
  assert.deepEqual(f.calls[1].body, smape);
});

test('non-student form support checks MAPE without needing booking or a school ID', async () => {
  const f = setup([
    { json: { medicalRecordTypes: ['smape', 'mape'], booking: false } },
    { status: 201, json: { record: { id: 'saved', userId: session.uid, ...mape } } },
  ]);
  assert.equal((await f.submit(mape)).examinationType, 'mape');
  assert.deepEqual(f.calls[1].body, mape);
});

test('a medical form acknowledgement must belong to the submitting patient', async () => {
  const f = setup([
    { json: { medicalRecordTypes: ['mape'] } },
    { json: { record: { id: 'saved', userId: 'other-patient', ...mape } } },
  ]);
  await assert.rejects(() => f.submit(mape), /could not confirm your medical record/);
});

test('readiness can fall back to another server and the form follows that server', async () => {
  const f = setup([
    { status: 503 },
    { json: { medicalRecordTypes: ['mape'] } },
    { status: 201, json: { record: { id: 'saved', userId: session.uid, ...mape } } },
  ], [local, render]);
  assert.equal((await f.submit(mape)).id, 'saved');
  assert.deepEqual(f.calls.map(call => call.url), [local + '/ready', render + '/ready', render + '/patient/medical-records']);
});

test('an unavailable form server returns a draft-safe message before attempting a write', async () => {
  const f = setup([new TypeError('Network request failed')]);
  await assert.rejects(() => f.submit(mape), /clinic server is unavailable.*medical form draft is still here/i);
  assert.deepEqual(f.calls.map(call => call.method), ['GET']);
});

test('a lost submission response prompts a history check without repeating the write', async () => {
  const f = setup([
    { json: { medicalRecordTypes: ['mape'] } },
    new TypeError('Network request failed'),
  ], [render, local]);
  await assert.rejects(() => f.submit(mape), /draft is still here.*check Medical Form History/i);
  assert.deepEqual(f.calls.map(call => call.url), [render + '/ready', render + '/patient/medical-records']);
});
