// Run only against an isolated local Realtime Database emulator:
// node test/queue-rules.emulator.cjs [port]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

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
    patientProviderIdentities:{patientA:{email:'patient@example.test'}},
    emailRegistry:{hash:{uid:'patientA'}}, socialAccounts:{google:{uid:'patientA'}},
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
  await denied('staff client cannot read account PIN verifiers', request('patientAccountPins/opaqueAccountKey','GET',undefined,userToken('staffA')));
  await denied('signed admin client cannot read account PIN verifiers', request('patientAccountPins','GET',undefined,userToken('claimAdmin',{admin:true})));
  await denied('patient cannot read whole database', request('','GET',undefined,patient));
  await denied('staff cannot read whole database including backend secrets', request('','GET',undefined,userToken('staffA')));
  for (const privatePath of ['patientProviderIdentities','emailRegistry','socialAccounts']) {
    await denied(`patient cannot read ${privatePath}`,request(privatePath,'GET',undefined,patient));
    await denied(`staff cannot read ${privatePath}`,request(privatePath,'GET',undefined,userToken('staffA')));
    await denied(`patient cannot forge ${privatePath}`,request(`${privatePath}/forged`,'PUT',{uid:'patientA'},patient));
    await denied(`staff cannot forge ${privatePath}`,request(`${privatePath}/forged`,'PUT',{uid:'patientA'},userToken('staffA')));
  }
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
  await denied('patient cannot add privileged userRole', request('users/patientA/userRole','PUT','admin',patient));
  await denied('patient cannot grant self admin flag', request('users/patientA/admin','PUT',true,patient));
  await denied('patient cannot grant self staff flag', request('users/patientA/staff','PUT',true,patient));
  await denied('patient cannot delete account record and recreate role', request('users/patientA','DELETE',undefined,patient));
  await denied('patient cannot read another profile', request('patientProfiles/patientB','GET',undefined,patient));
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
  await denied('another patient cannot steal a notification',request('notifications/a/userId','PUT','patientB',userToken('patientB')));
  await denied('patient cannot transfer notification to someone else',request('notifications/a/userId','PUT','patientB',patient));
  await allowed('patient can delete own notification',request('notifications/a','DELETE',undefined,patient));
  await allowed('new signup can create patient profile',request('users/newPatient','PUT',{role:'patient',fullName:'New Patient'},userToken('newPatient')));
  await denied('new signup cannot choose staff role',request('users/newStaff','PUT',{role:'staff'},userToken('newStaff')));
  for (const field of ['accountRole','userRole','admin','staff']) {
    const uid = `newEscalation_${field}`;
    await denied(`signup cannot inject ${field}`,request(`users/${uid}`,'PUT',{role:'patient',[field]:field.endsWith('Role') ? 'admin' : true},userToken(uid)));
  }
  await allowed('staff can list full queue',request('queueEntries','GET',undefined,userToken('staffA')));
  await allowed('staff can update queue',request('queueEntries/a','PATCH',{status:'serving'},userToken('staffA')));
  await allowed('signed staff claim can manage queue',request('queueEntries/b','PATCH',{status:'completed'},userToken('claimStaff',{role:'staff'})));
  for (const collection of ['users','patientProfiles','appointments','queueEntries','medicalRecords','notifications','payments','inventory','stockTransactions','appointmentServices']) {
    await allowed(`staff collection read preserved: ${collection}`,request(collection,'GET',undefined,userToken('staffA')));
  }
  await allowed('Admin backend can publish queue',request('queueEntries/b','PATCH',{status:'skipped'}));
  // Optional read-only compatibility check using the real desktop client.
  // All fetches are redirected to this isolated emulator; never to production.
  if (process.argv[3]) {
    const desktopRoot = path.resolve(process.argv[3]);
    await request('users/adminA','PUT',{role:'admin',fullName:'Test Administrator'});
    for (const [uid,role] of [['staffA','staff'],['adminA','admin']]) {
      const context = vm.createContext({
        window:{alphaFirebaseConfig:{apiKey:'test-only',projectId:'alpha-star-clinic-mobile',
          authDomain:'alpha-star-clinic-mobile.firebaseapp.com',
          databaseURL:'https://alpha-star-clinic-mobile-default-rtdb.firebaseio.com'},
          alphaApiBaseUrl:'http://never-used.invalid/api'},
        structuredClone,AbortController,TextDecoder,URLSearchParams,setTimeout,clearTimeout,setInterval,clearInterval,
        fetch:(url,options={})=>{
          const incoming = new URL(url);
          assert.equal(incoming.hostname,'alpha-star-clinic-mobile-default-rtdb.firebaseio.com');
          const local = new URL(`${base}${incoming.pathname}`);
          local.search = incoming.search;
          local.searchParams.set('ns',namespace);
          return fetch(local,options);
        },
      });
      for (const filename of ['live-sync.js','firebase-service.js']) {
        vm.runInContext(fs.readFileSync(path.join(desktopRoot,'src/js',filename),'utf8'),context);
      }
      const clinic = await context.window.AlphaFirebase.loadClinicData(userToken(uid),uid,role);
      assert.ok(clinic.patients.some(row=>row.userId==='patientA'));
      assert.ok(clinic.appointments.length>0);
      await context.window.AlphaFirebase.loadOwnProfile(userToken(uid),uid,role);
      console.log(`PASS actual desktop ${role} clinic and own-profile loading`);
    }
  }
  console.log('Queue access and existing patient flow checks passed against the local Firebase emulator.');
})().catch((error) => {console.error(error); process.exitCode = 1;});
