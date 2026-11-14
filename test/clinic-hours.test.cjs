const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript');
function load(source) { const module = { exports: {} }; vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { module, exports: module.exports }); return module.exports; }
const hours = load(fs.readFileSync('src/lib/clinicHours.ts', 'utf8'));

test('staff-chat hours copy omits the time-zone caption while keeping the opening window', () => {
  assert.equal(hours.STAFF_SUPPORT_HOURS, 'Staff Support is available daily from 7:00 AM to 5:00 PM.');
});
test('clinic and staff hours use Manila dates and include lunch, with exact opening and closing boundaries', () => {
  const source = fs.readFileSync('src/App.tsx', 'utf8');
  const dashboard = load('export ' + source.match(/^function getClinicOpenStatus\([\s\S]*?^\}/m)[0]);
  for (const [value, open] of [['2026-11-09T22:59:59Z', false], ['2026-11-09T23:00:00Z', true], ['2026-11-10T04:30:00Z', true], ['2026-11-10T08:59:59Z', true], ['2026-11-10T09:00:00Z', false]]) {
    assert.equal(hours.isClinicOpen(Date.parse(value)), open, value);
    assert.equal(dashboard.getClinicOpenStatus(new Date(value)).isOpen, open, value);
  }
  assert.match(dashboard.getClinicOpenStatus(new Date('2026-11-10T04:30:00Z')).label, /7:00 AM–5:00 PM/);
});
test('legacy booking, schedule and queue pages cannot reopen, while medical forms remain available', () => {
  const { patientNavigation } = load(fs.readFileSync('src/lib/patientNavigation.ts', 'utf8'));
  for (const screen of ['appointments', 'reschedule', 'schedule', 'queue']) {
    const next = patientNavigation({ screen, previousScreen: screen });
    assert.equal(next.screen, 'dashboard'); assert.equal(next.previousScreen, 'dashboard');
  }
  assert.equal(patientNavigation({ screen: 'records' }).screen, 'records');
  const source = fs.readFileSync('src/App.tsx', 'utf8');
  assert.match(source, /const patientNavItems = \["dashboard", "clinicalHistory", "records", "profile"\]/);
  assert.doesNotMatch(source, /<MenuRow[^\n]*text="Appointment Schedule"/);
  assert.match(source, /onPress=\{humanSupportBubbleOpen \? dismissHumanSupport : closeTawkAssistant\}/);
});
