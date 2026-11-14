'use strict';
// Stage only this verified Android UI release; leave database rules and cleanup work local.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8', windowsHide: true, maxBuffer: 4 * 1024 * 1024 });
assert.equal(git(['diff', '--cached', '--name-only']).trim(), '', 'Preserve the existing index');
assert.equal(git(['remote', 'get-url', 'origin']).trim(), 'https://github.com/sambal01/alphastar-mobile.git');
const config = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
assert.equal(config.version, '1.0.83'); assert.equal(config.android.versionCode, 84);
const verified = JSON.parse(fs.readFileSync(path.join(root, '.expo/apk84-verification.json'), 'utf8'));
assert.equal(verified.version, config.version); assert.equal(verified.build, config.android.versionCode);
assert.equal(verified.signatureVerified, true); assert.equal(verified.certificateMatchesPrevious, true);
const files = ['app.json', 'src/App.tsx', 'src/components/ClinicalHistory.tsx', 'src/components/ExaminationKindSelector.tsx',
  'src/components/ConnectedSelect.tsx', 'src/components/ExaminationFormPreview.tsx', 'src/lib/examinationPrint.ts',
  'scripts/verify-android-release.cjs', 'scripts/stage-form-layout-release.cjs', 'docs/release-1.0.83.md',
  'test/clinical-history.test.cjs', 'test/medical-history-layout.test.cjs', 'test/medical-form-export.test.cjs',
  'test/inspect-mobile-export.py', 'test/helpers/medical-form-controls.cjs', 'test/medical-form-controls.test.cjs', 'test/medical-form-controls-preview.cjs'];
for (const name of files) assert.ok(!/-----BEGIN (?:RSA |EC )?PRIVATE KEY-----|\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})/.test(fs.readFileSync(path.join(root, name), 'utf8')), 'Credential-like content in ' + name);
git(['add', '--', ...files]);
const staged = git(['diff', '--cached', '--name-only']).trim().split(/\r?\n/);
assert.ok(staged.every(name => files.includes(name))); git(['diff', '--cached', '--check']);
console.log(JSON.stringify({ staged, version: verified.version, build: verified.build, unrelatedChangesPreserved: true }, null, 2));
