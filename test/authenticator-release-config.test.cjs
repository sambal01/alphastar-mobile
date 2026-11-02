const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');

test('authenticator release excludes Storage and points at the isolated RTDB rules', () => {
  const release = JSON.parse(fs.readFileSync('firebase.authenticator-release.json', 'utf8'));
  const local = JSON.parse(fs.readFileSync('firebase.authenticator-release-test.json', 'utf8'));
  assert.equal(release.storage, undefined);
  assert.equal(local.storage, undefined);
  assert.equal(local.emulators.storage, undefined);
  assert.equal(release.database.rules, 'security/authenticator/database.rules.json');
  assert.equal(release.firestore.rules, 'firestore.rules');
  assert.deepEqual(local.database, release.database);
  assert.deepEqual(local.firestore, release.firestore);
});

test('isolated rules add MFA checks and prohibit patient audit forgery; other backed-up permissions stay unchanged', () => {
  const source = JSON.parse(fs.readFileSync('security/authenticator/database.rules.json', 'utf8'));
  assert.deepEqual(source.rules.patientAuthenticator, { '.read': false, '.write': false });
  delete source.rules.patientAuthenticator;
  assert.deepEqual(source.rules.humanChats, { '.read': false, '.write': false, '.indexOn': ['updatedAt'] });
  assert.deepEqual(source.rules.humanChatMessages, { '.read': false, '.write': false });
  delete source.rules.humanChats;
  delete source.rules.humanChatMessages;
  assert.deepEqual(source.rules.nativeChatAccess, { '.read': false, '.write': false });
  assert.deepEqual(source.rules.nativeChatMessages, { '.read': false, '.write': false, '$id': { '.indexOn': ['time'] } });
  delete source.rules.nativeChatAccess;
  delete source.rules.nativeChatMessages;
  const guard = "auth != null && !root.child('patientAuthenticator').child(auth.uid).child('transition').exists() && (root.child('patientAuthenticator').child(auth.uid).child('enabled').val() !== true || (auth.token.firebase.sign_in_provider === 'custom' && auth.token.alphastarMfaRevision === root.child('patientAuthenticator').child(auth.uid).child('revision').val() && auth.token.alphastarMfaProvider === root.child('patientAuthenticator').child(auth.uid).child('provider').val()))";
  let guarded = 0;
  const publicReads = [];
  function restore(row, path = '') {
    for (const [key, value] of Object.entries(row)) {
      if ((key === '.read' || key === '.write') && typeof value === 'string') {
        const prefix = `(${guard}) && (`;
        assert.ok(value.startsWith(prefix) && value.endsWith(')'), `Missing MFA guard at ${path}/${key}`);
        row[key] = value.slice(prefix.length, -1);
        guarded++;
      } else if (value === true && key === '.read') publicReads.push(`${path}/${key}`);
      else if (value && typeof value === 'object' && !Array.isArray(value)) restore(value, `${path}/${key}`);
    }
  }
  restore(source.rules);
  assert.ok(guarded > 30);
  assert.deepEqual(publicReads.sort(), ['/clinicSettings/.read', '/schedules/.read', '/services/.read']);
  // Explicit, reviewed permission delta beyond the original MFA-only rollout.
  assert.equal(source.rules.auditLogs['.write'],
    "auth != null && (root.child('users').child(auth.uid).child('role').val() === 'admin' || root.child('users').child(auth.uid).child('role').val() === 'staff')");
  source.rules.auditLogs['.write'] = 'auth != null';
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(source)).digest('hex'),
    'dfc3fd235665e0f18cc84bc876aef1440b8001c06de79bd1bc0a06d50297102b');
});
