const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync('src/lib/pinVault.ts', 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
const pinVaultModule = { exports: {} };
vm.runInNewContext(compiled, { exports: pinVaultModule.exports });
const { PIN_IDLE_MS, shouldRequirePinOnResume } = pinVaultModule.exports;

test('resume within ten minutes does not require a PIN or reset the current form', () => {
  const now = 1_800_000_000_000;
  assert.equal(shouldRequirePinOnResume(now - PIN_IDLE_MS + 1, now), false);
});

test('resume at ten idle minutes requires the PIN', () => {
  const now = 1_800_000_000_000;
  assert.equal(shouldRequirePinOnResume(now - PIN_IDLE_MS, now), true);
});

test('a locked recovery session requires the PIN even when the app reopens immediately', () => {
  assert.equal(shouldRequirePinOnResume(0, 1_800_000_000_000), true);
});

test('missing or future activity timestamps fail closed to PIN login', () => {
  const now = 1_800_000_000_000;
  assert.equal(shouldRequirePinOnResume(null, now), true);
  assert.equal(shouldRequirePinOnResume(Number.NaN, now), true);
  assert.equal(shouldRequirePinOnResume(now + 1, now), true);
});
