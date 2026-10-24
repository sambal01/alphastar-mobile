// Run only against an isolated local Realtime Database emulator:
// node test/queue-rules.emulator.cjs [port]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const port = Number(process.argv[2] || 9019);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid local emulator port');
const base = `http://127.0.0.1:${port}`;
const namespace = 'demo-alphastar-queue-rules';
const rules = JSON.parse(fs.readFileSync(path.join(__dirname, '../../database.rules.json'), 'utf8'));
function userToken(uid, claims = {}) {
  const now = Math.floor(Date.now() / 1000);
  const payload = {iss:`https://securetoken.google.com/${namespace}`, aud:namespace, sub:uid, user_id:uid, iat:now, exp:now+3600, auth_time:now, firebase:{sign_in_provider:'custom'}, ...claims};
  return `${Buffer.from(JSON.stringify({alg:'none',typ:'JWT'})).toString('base64url')}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.`;
}
async function request(location, method = 'GET', body, token = 'owner', query = {}) {
  const url = new URL(`${base}/${location}.json`);
  url.searchParams.set('ns', namespace);
  if (token !== 'owner') url.searchParams.set('auth', token);
  for (const [key,value] of Object.entries(query)) url.searchParams.set(key, JSON.stringify(value));
  const response = await fetch(url, {method, headers:{...(token === 'owner' ? {Authorization:'Bearer owner'} : {}),'Content-Type':'application/json'}, body:body === undefined ? undefined : JSON.stringify(body)});
  const result = await response.json();
  return {status:response.status, result};
}

(async () => {
  const loaded = await request('.settings/rules', 'PUT', rules);
  assert.equal(loaded.status, 200, JSON.stringify(loaded.result));
  assert.equal((await request('', 'PUT', {
    users:{patientA:{role:'patient',fullName:'Juan Dela Cruz'}, patientB:{role:'patient'}, staffA:{role:'staff'}},
    patientProfiles:{patientA:{userId:'patientA',fullName:'Juan Dela Cruz'}},
    patientAccountPins:{opaqueAccountKey:{verifier:'peppered-test-verifier'}},
    queueEntries:{a:{userId:'patientA',patientName:'Juan Dela Cruz',status:'waiting'}, b:{userId:'patientB',patientName:'Maria Santos',status:'serving'}},
    appointments:{a:{userId:'patientA',status:'scheduled',serviceName:'ECG',scheduledAt:'2099-09-10T01:00:00Z'}},
    medicalRecords:{a:{userId:'patientA'}}, notifications:{a:{userId:'patientA',read:false}}, payments:{a:{userId:'patientA'}}
  })).status, 200);
  const patient = userToken('patientA');
  const allowed = async (label, operation) => {const result = await operation; assert.equal(result.status,200,`${label}: ${JSON.stringify(result)}`); console.log(`PASS ${label}`);};
  const denied = async (label, operation) => {const result = await operation; assert.equal(result.status,401,`${label}: ${JSON.stringify(result)}`); console.log(`PASS ${label}`);};
  await denied('patient cannot read account PIN verifiers', request('patientAccountPins','GET',undefined,patient));
  await denied('patient cannot read an individual account PIN verifier', request('patientAccountPins/opaqueAccountKey','GET',undefined,patient));
  await denied('patient cannot replace an account PIN verifier', request('patientAccountPins/opaqueAccountKey','PUT',{verifier:'forged'},patient));
  await denied('staff client cannot write an account PIN verifier', request('patientAccountPins/opaqueAccountKey','PUT',{verifier:'forged'},userToken('staffA')));
  await allowed('inherited staff root read includes only peppered metadata', request('patientAccountPins/opaqueAccountKey','GET',undefined,userToken('staffA')));
  await denied('patient cannot list all raw queue entries', request('queueEntries','GET',undefined,patient));
  await denied('patient cannot read another patient row', request('queueEntries/b','GET',undefined,patient));
  await allowed('patient reads own queue entry', request('queueEntries/a','GET',undefined,patient));
  await allowed('patient query preserves own queue stream', request('queueEntries','GET',undefined,patient,{orderBy:'userId',equalTo:'patientA'}));
  await denied('query cannot request another patient', request('queueEntries','GET',undefined,patient,{orderBy:'userId',equalTo:'patientB'}));
  await denied('patient cannot create queue entry', request('queueEntries/c','PUT',{userId:'patientA',status:'waiting'},patient));
  await denied('patient cannot change own queue status', request('queueEntries/a','PATCH',{status:'serving'},patient));
  await denied('patient cannot delete own queue entry', request('queueEntries/a','DELETE',undefined,patient));
  await denied('patient cannot replace queue at parent', request('queueEntries','PUT',{},patient));
  await denied('patient cannot change role to staff', request('users/patientA/role','PUT','staff',patient));
  await denied('patient cannot add privileged accountRole', request('users/patientA/accountRole','PUT','admin',patient));
  await denied('patient cannot create privileged staff record', request('staff/patientA','PUT',{role:'admin'},patient));
  await denied('patient cannot self-approve appointment', request('appointments/a/status','PUT','approved',patient));
  await denied('patient cannot rewrite booked service', request('appointments/a/serviceName','PUT','Digital X-Ray',patient));
  await allowed('patient can request a reschedule', request('appointments/a','PATCH',{status:'reschedule_requested',requestedScheduledAt:'2099-09-10T02:00:00Z',updatedAt:new Date().toISOString(),updatedBy:'patientA'},patient));
  await allowed('patient profile edit preserved', request('patientProfiles/patientA','PATCH',{contactNumber:'09123456789'},patient));
  await allowed('patient name edit preserved', request('users/patientA','PATCH',{fullName:'Juan D. Cruz'},patient));
  for (const collection of ['appointments','medicalRecords','notifications','payments']) {
    await allowed(`own ${collection} query preserved`,request(collection,'GET',undefined,patient,{orderBy:'userId',equalTo:'patientA'}));
  }
  await allowed('patient can mark notification read',request('notifications/a','PATCH',{read:true},patient));
  await allowed('patient can delete own notification',request('notifications/a','DELETE',undefined,patient));
  await allowed('new signup can create patient profile',request('users/newPatient','PUT',{role:'patient',fullName:'New Patient'},userToken('newPatient')));
  await denied('new signup cannot choose staff role',request('users/newStaff','PUT',{role:'staff'},userToken('newStaff')));
  await allowed('staff can list full queue',request('queueEntries','GET',undefined,userToken('staffA')));
  await allowed('staff can update queue',request('queueEntries/a','PATCH',{status:'serving'},userToken('staffA')));
  await allowed('signed staff claim can manage queue',request('queueEntries/b','PATCH',{status:'completed'},userToken('claimStaff',{role:'staff'})));
  await allowed('Admin backend can publish queue',request('queueEntries/b','PATCH',{status:'skipped'}));
  console.log('Queue access and existing patient flow checks passed against the local Firebase emulator.');
})().catch((error) => {console.error(error); process.exitCode = 1;});
