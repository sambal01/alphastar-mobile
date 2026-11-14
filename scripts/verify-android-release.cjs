'use strict';
// Inspect the actual signed APK, not just its filename or Gradle metadata.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), zlib = require('node:zlib');
const assert = require('node:assert/strict'), { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..'), config = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
const version = config.version, build = config.android.versionCode;
const evidence = path.join(root, '.expo'), folder = path.join(root, 'android/app/build/outputs/apk/release');
const apk = path.join(folder, 'app-release.apk'), filename = `Alphastar-${version}-build${build}.apk`, namedApk = path.join(folder, filename);
const hash = data => crypto.createHash('sha256').update(data).digest('hex');
const snapshot = JSON.parse(fs.readFileSync(path.join(evidence, `apk${build}-source-manifest.json`), 'utf8'));
assert.equal(snapshot.version, version); assert.equal(snapshot.build, build);
for (const [relative, digest] of Object.entries(snapshot.files)) assert.equal(hash(fs.readFileSync(path.join(root, relative))), digest, 'Source changed during build: ' + relative);
const metadata = JSON.parse(fs.readFileSync(path.join(folder, 'output-metadata.json'), 'utf8'));
assert.equal(metadata.applicationId, 'com.alphastar.mobile');
assert.equal(metadata.elements[0].versionName, version); assert.equal(metadata.elements[0].versionCode, build);
const androidTools = process.env.ALPHASTAR_BUILD_TOOLS || 'C:/Users/Fredilito Sambal/AppData/Local/Android/Sdk/build-tools/36.1.0';
const java = path.join(process.env.ALPHASTAR_BUILD_JAVA_HOME || 'C:/Program Files/Android/Android Studio/jbr', 'bin/java.exe');
const signature = execFileSync(java, ['-jar', path.join(androidTools, 'lib/apksigner.jar'), 'verify', '--print-certs', apk], { encoding: 'utf8', windowsHide: true });
const certificateSha256 = 'fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c';
assert.ok(signature.includes('Signer #1 certificate SHA-256 digest: ' + certificateSha256), 'Existing signing certificate must match');
const manifest = execFileSync(path.join(androidTools, 'aapt.exe'), ['dump', 'badging', apk], { encoding: 'utf8', windowsHide: true });
assert.ok(manifest.includes(`package: name='com.alphastar.mobile' versionCode='${build}' versionName='${version}'`));
const bytes = fs.readFileSync(apk);
let end = -1;
for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
  if (bytes.readUInt32LE(i) === 0x06054b50 && i + 22 + bytes.readUInt16LE(i + 20) === bytes.length) { end = i; break; }
}
assert.ok(end >= 0, 'APK ZIP directory missing');
const count = bytes.readUInt16LE(end + 10);
let offset = bytes.readUInt32LE(end + 16), bundle;
const nativeModules = { notifications: false, securestore: false, print: false, sharing: false, crypto: false, clipboard: false, imagemanipulator: false };
const templateHashes = Object.fromEntries(['SMAPE','MAPE'].map(name=>[name,hash(fs.readFileSync(path.join(root,'assets',name+'.pdf')))]));
const packagedExaminationTemplates = {SMAPE:false,MAPE:false};
for (let i = 0; i < count; i++) {
  assert.equal(bytes.readUInt32LE(offset), 0x02014b50);
  const nameLength = bytes.readUInt16LE(offset + 28), extraLength = bytes.readUInt16LE(offset + 30), commentLength = bytes.readUInt16LE(offset + 32);
  const name = bytes.subarray(offset + 46, offset + 46 + nameLength).toString('utf8');
  if (/\.pdf$/i.test(name)) {
    const local=bytes.readUInt32LE(offset+42),method=bytes.readUInt16LE(offset+10),start=local+30+bytes.readUInt16LE(local+26)+bytes.readUInt16LE(local+28);
    const packed=bytes.subarray(start,start+bytes.readUInt32LE(offset+20)),data=method===8?zlib.inflateRawSync(packed):packed;
    for(const [label,digest] of Object.entries(templateHashes)) packagedExaminationTemplates[label] ||= hash(data)===digest;
  }
  if (name === 'assets/index.android.bundle') {
    const method = bytes.readUInt16LE(offset + 10), size = bytes.readUInt32LE(offset + 20), fullSize = bytes.readUInt32LE(offset + 24), local = bytes.readUInt32LE(offset + 42);
    assert.equal(bytes.readUInt32LE(local), 0x04034b50);
    const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
    assert.ok(start + size <= bytes.length && fullSize < 160 * 1024 * 1024);
    assert.ok(method === 0 || method === 8);
    bundle = method === 0 ? bytes.subarray(start, start + size) : zlib.inflateRawSync(bytes.subarray(start, start + size), { maxOutputLength: 160 * 1024 * 1024 });
    assert.equal(bundle.length, fullSize);
  }
  if (/^classes\d*\.dex$/.test(name)) {
    const local = bytes.readUInt32LE(offset + 42), method = bytes.readUInt16LE(offset + 10);
    const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
    const packed = bytes.subarray(start, start + bytes.readUInt32LE(offset + 20));
    const dex = method === 8 ? zlib.inflateRawSync(packed, { maxOutputLength: 160 * 1024 * 1024 }) : packed;
    for (const module of Object.keys(nativeModules)) nativeModules[module] ||= dex.includes(Buffer.from('expo/modules/' + module + '/'));
  }
  offset += 46 + nameLength + extraLength + commentLength;
}
assert.ok(bundle, 'JavaScript bundle missing');
for (const [module, included] of Object.entries(nativeModules)) assert.ok(included, 'Native module missing from APK: ' + module);
for(const [label,included] of Object.entries(packagedExaminationTemplates)) assert.ok(included,'New examination template missing from APK: '+label);
for (const text of ['Medical Form', 'Select student or non-student', 'Non-student', 'Attach photo', 'Present Address', 'Requested By', 'Previous Forms']) assert.ok(bundle.includes(Buffer.from(text)), 'PDF/form navigation update missing: ' + text);
assert.ok(!bundle.includes(Buffer.from('Medical Info Form')), 'Old form title is still packaged');
assert.equal(hash(bundle), hash(fs.readFileSync(path.join(root, 'android/app/build/generated/assets/react/release/index.android.bundle'))));
assert.ok(!bundle.includes(Buffer.from('Find a date and time that works better for you.')), 'Removed intro is still packaged');
for (const text of ['alphastar-mobile.onrender.com', '7:00 AM', '5:00 PM']) assert.ok(bundle.includes(Buffer.from(text)), 'Required feature missing: ' + text);
for (const text of [
  'Choose one service. Home visits run from 7:00 AM to 10:00 AM, with three patients per day across all services.',
  'Select a date to view available appointment times.',
  'Up to 3 home-service patients per day. Gray dates are unavailable or full.',
  'One patient per time slot. Booked times are gray.',
  'Maximum three patients per day across all home services. A full day is unavailable; choose another date.',
  'Your request is pending staff approval. Wait for staff to approve it and coordinate your home visit and any payment before proceeding.',
  'Your request is pending staff approval. Wait for approval and staff instructions before proceeding with your home visit or any payment. View your request in Appointment Schedule or Notifications.',
]) assert.ok(!bundle.includes(Buffer.from(text)), 'Removed booking instructions are still packaged: ' + text);
for (const text of ['Staff Support is available daily from 7:00 AM to 5:00 PM.', 'Clinic updates']) assert.ok(bundle.includes(Buffer.from(text)), 'Clinic/support hours missing: ' + text);
for (const text of ['Medical Records History', 'Medical Forms History', '/patient/clinical-records', 'Findings / results', 'No medical results yet']) assert.ok(bundle.includes(Buffer.from(text)), 'Clinical history update missing: ' + text);
assert.ok(!bundle.includes(Buffer.from('Enter available measurements. Leave a field blank if it has not been measured yet.')), 'Removed patient vital-sign entry is still packaged');
for (const text of ['No, stay logged in', 'Yes, log out', 'Keep appointment', 'Back to Notifications']) assert.ok(bundle.includes(Buffer.from(text)), 'Shared dialog/notification flow missing: ' + text);
for (const text of ['Appointment update', 'Prepare a Support Message', 'Message for staff', 'What is it about?', 'What do you need help with?', 'Prepared message (not sent)', 'Copy message', 'alphastar.patient-chat.v1.']) assert.ok(bundle.includes(Buffer.from(text)), 'Saved chat/support/update feature missing: ' + text);
for (const text of ['Clear Chat', 'Clear this chat?']) assert.ok(!bundle.includes(Buffer.from(text)), 'Removed destructive chat control is still packaged: ' + text);
for (const text of ['Chat with staff', 'Chat with clinic staff inside Alphastar.', '/patient-support/chats/', 'Message for clinic staff', 'Earlier messages']) assert.ok(bundle.includes(Buffer.from(text)), 'Native staff messaging missing: ' + text);
for (const text of ['Yes, connect me to support', 'Was our staff helpful?', 'End conversation', 'Continue conversation', 'Like', 'Dislike', 'Continue this conversation?', 'Feedback comment', 'Share your feedback', 'Submit feedback']) assert.ok(bundle.includes(Buffer.from(text)), 'Support lifecycle missing: ' + text);
for (const text of ['is typing…', 'Alphastar Staff', '/typing', 'Just now']) assert.ok(bundle.includes(Buffer.from(text)) || bundle.includes(Buffer.from(text, 'utf16le')), 'Chat identity/typing update missing: ' + text);
for (const text of ['Alphastar Support (System Message)', 'Alphastar Help Bot', 'Unable to save feedback. Tap Submit feedback to retry.']) assert.ok(bundle.includes(Buffer.from(text)) || bundle.includes(Buffer.from(text, 'utf16le')), 'Updated support presentation missing: ' + text);
for (const text of ['Staff Support', 'Talk to Staff Support', 'Feedback is optional.', 'Comment (optional)']) assert.ok(bundle.includes(Buffer.from(text)), 'Optional staff-feedback update missing: ' + text);
assert.ok(!bundle.includes(Buffer.from('Show this reference to the staff to proceed and for payment.')), 'Old proceed/payment instruction is still packaged');
const map = JSON.parse(fs.readFileSync(path.join(root, 'android/app/build/generated/sourcemaps/react/release/index.android.bundle.map'), 'utf8'));
// Legal notices may explain the clinic's time zone; the visible chat caption must not.
const hoursSourceIndex = map.sources.findIndex(name => name.replace(/\\/g, '/').endsWith('/src/lib/clinicHours.ts'));
assert.ok(hoursSourceIndex >= 0, 'Packaged clinic-hours source missing');
assert.ok(!map.sourcesContent[hoursSourceIndex].includes('Staff Support is available daily from 7:00 AM to 5:00 PM (Philippine time).'), 'Old staff-chat time-zone caption is packaged');
const includedSources = [], unusedSources = [];
for (const relative of Object.keys(snapshot.files).filter(name => name === 'index.ts' || /^(?:src|schemas)\/.*\.(?:tsx?|js)$/.test(name))) {
  const matches = map.sources.map((name, index) => ({ name: name.replace(/\\/g, '/'), index })).filter(row => !row.name.includes('/node_modules/') && row.name.endsWith('/' + relative));
  if (!matches.length) { unusedSources.push(relative); continue; }
  assert.equal(matches.length, 1, 'Duplicate source: ' + relative);
  assert.equal(map.sourcesContent[matches[0].index], fs.readFileSync(path.join(root, relative), 'utf8'), 'Packaged source is stale: ' + relative);
  includedSources.push(relative);
}
for (const required of ['src/App.tsx', 'src/components/RescheduleAppointment.tsx', 'src/components/RescheduleConfirmation.tsx', 'src/components/BookingDatePicker.tsx', 'src/components/ServiceTimeSlots.tsx', 'src/lib/api.ts', 'src/lib/useAppointmentPush.ts']) assert.ok(includedSources.includes(required));
for (const required of ['src/components/PatientAlertHost.tsx', 'src/lib/patientAlerts.ts', 'src/theme/popup.ts']) assert.ok(includedSources.includes(required), 'Shared popup source missing: ' + required);
for (const required of ['src/components/SupportMessageForm.tsx', 'src/lib/supportMessage.ts', 'src/lib/chatConversation.ts', 'src/lib/patientChatHistoryStore.ts', 'src/lib/usePatientChatHistory.ts', 'src/lib/patientDrafts.ts', 'src/components/ScheduleHistory.tsx']) assert.ok(includedSources.includes(required), 'Saved chat/support/update source missing: ' + required);
for (const required of ['src/components/StaffChat.tsx', 'src/components/ChatTypingIndicator.tsx', 'src/lib/staffChat.ts', 'src/lib/clinicHours.ts']) assert.ok(includedSources.includes(required), 'Native staff messaging source missing: ' + required);
for (const required of ['src/components/ClinicalHistory.tsx', 'src/lib/clinicalHistory.ts']) assert.ok(includedSources.includes(required), 'Released medical history source missing: ' + required);
for(const required of ['schemas/examination-forms.js','schemas/examination-export.js','schemas/examination-pdf.js','src/lib/examinations.ts','src/lib/examinationPrint.ts','src/components/ExaminationFormPreview.tsx','src/components/ExaminationKindSelector.tsx','src/components/PreviousMedicalForms.tsx']) assert.ok(includedSources.includes(required),'Examination source missing: '+required);
const appIndex = map.sources.findIndex(name=>name.replace(/\\/g,'/').endsWith('/src/App.tsx'));
assert.ok(appIndex>=0);
const appSource = map.sourcesContent[appIndex];
assert.ok(/onPress=\{onOpenMedicalHistory\}[^\n]*text="Medical Forms History"/.test(appSource), 'Profile Account history link is missing');
assert.ok(appSource.includes('style={styles.recordInputSurface}'), 'Input labels are not anchored to the input surface');
assert.ok(!appSource.includes('const longLabel = label.length > 18'), 'Old floating-label geometry is still packaged');
const selectorIndex = map.sources.findIndex(name=>name.replace(/\\/g,'/').endsWith('/src/components/ExaminationKindSelector.tsx'));
assert.ok(selectorIndex>=0 && map.sourcesContent[selectorIndex].includes('ConnectedSelect'), 'Attached patient-type dropdown is missing');
const connectedIndex = map.sources.findIndex(name=>name.replace(/\\/g,'/').endsWith('/src/components/ConnectedSelect.tsx'));
assert.ok(connectedIndex>=0 && map.sourcesContent[connectedIndex].includes('<Modal transparent'), 'Stationary anchored selector is missing');
assert.ok(appSource.includes('Sharing.shareAsync(uri') && !appSource.includes('await FileSystem.deleteAsync(uri, {idempotent:true})'), 'Native PDF file must survive the viewer hand-off');
const clinicalIndex = map.sources.findIndex(name=>name.replace(/\\/g,'/').endsWith('/src/components/ClinicalHistory.tsx'));
assert.ok(clinicalIndex>=0 && !map.sourcesContent[clinicalIndex].includes('onPress={onOpenForms}'), 'Old clinical-page forms-history shortcut is still packaged');
const mainActions = appSource.match(/const assistantQuickActions:[\s\S]*?\n\];/)[0];
assert.ok(!mainActions.includes('support-message'), 'Removed main-menu support draft is still packaged');
assert.ok(appSource.includes('"dashboard", "clinicalHistory", "records", "profile"'), 'Four workspace tabs missing');
const chatIndex = map.sources.findIndex(name=>name.replace(/\\/g,'/').endsWith('/src/components/StaffChat.tsx'));
assert.ok(chatIndex>=0&&!map.sourcesContent[chatIndex].includes('!feedback && messages.map'), 'Feedback must keep the conversation visible');
assert.ok(includedSources.includes('src/lib/useKeyboardFormScroll.ts'), 'Medical form scroll controller is missing');
for (const text of ['medical-form-', 'resetToTop']) assert.ok(bundle.includes(Buffer.from(text)), 'Medical section scroll fix missing: ' + text);
for (const [name, digest] of Object.entries(snapshot.previous)) {
  const destination = path.join(folder, name), backup = path.join(evidence, 'apk-backups', name);
  if (!fs.existsSync(destination)) {
    assert.equal(hash(fs.readFileSync(backup)), digest, 'Previous APK backup changed: ' + name);
    fs.copyFileSync(backup, destination, fs.constants.COPYFILE_EXCL);
  }
  assert.equal(hash(fs.readFileSync(destination)), digest, 'Previous APK changed: ' + name);
}
const sha256 = hash(bytes);
if (fs.existsSync(namedApk)) assert.equal(hash(fs.readFileSync(namedApk)), sha256, 'Refusing to overwrite a different named APK');
else fs.copyFileSync(apk, namedApk, fs.constants.COPYFILE_EXCL);
const checksum = `${sha256}  ${filename}\n`, sidecar = namedApk + '.sha256';
if (fs.existsSync(sidecar)) assert.equal(fs.readFileSync(sidecar, 'utf8'), checksum);
else fs.writeFileSync(sidecar, checksum, { flag: 'wx' });
const report = { version, build, package: 'com.alphastar.mobile', filename, apk: namedApk, bytes: bytes.length, sha256, certificateSha256,
  signatureVerified: true, certificateMatchesPrevious: true, manifestVerified: true, packagedBundleMatchesGeneratedBundle: true, nativeModules, packagedExaminationTemplates,
  sourceManifestFilesUnchanged: Object.keys(snapshot.files).length, includedSources, unusedSources,
  removedRescheduleIntroAbsent: true, developmentSigned: true, installedOnPhone: false, backendDeployed: false,
  previousApksPreserved: Object.keys(snapshot.previous).filter(name => name.endsWith('.apk')).length };
fs.writeFileSync(path.join(evidence, `apk${build}-verification.json`), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
