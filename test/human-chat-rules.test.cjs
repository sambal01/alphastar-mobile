const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

for (const file of ['database.rules.json', 'security/authenticator/database.rules.json']) {
  test(`${file} indexes the bounded Human Chat inbox without exposing support data`, () => {
    const { rules } = JSON.parse(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'));
    assert.equal(rules['.read'], false);
    assert.equal(rules['.write'], false);
    assert.deepEqual(rules.humanChats, { '.read': false, '.write': false, '.indexOn': ['updatedAt'] });
    assert.deepEqual(rules.humanChatMessages, { '.read': false, '.write': false });
    assert.deepEqual(rules.nativeChatAccess, { '.read': false, '.write': false });
    assert.deepEqual(rules.nativeChatMessages, { '.read': false, '.write': false, '$id': { '.indexOn': ['time'] } });
    const source = fs.readFileSync(path.join(__dirname, '../backend/src/human-chat.js'), 'utf8');
    assert.match(source, /ref\("humanChats"\)\.orderByChild\("updatedAt"\)/);
    assert.match(source, /query\.limitToLast\(50\)\.get\(\)/);
    assert.match(source, /query\.endBefore\(time, key\)/);
  });
}
