const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

function load(file, overrides = {}) {
  const source = fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(compiled, { module, exports: module.exports, require: name => overrides[name] || (name.endsWith('/theme/typography') ? load('theme/typography.ts') : name.endsWith('/theme/layout') ? load('theme/layout.ts') : require(name)) });
  return module.exports;
}
const dates = load('lib/bookingDate.ts');

test('dates reject impossible and incomplete calendar dates', () => {
  for (const value of ['2026-02-29', '2026-04-31', '2026-13-01', '2026-00-10', '2026-9-1', '', 'hello']) assert.equal(dates.isBookingDate(value), false, value);
  for (const value of ['2028-02-29', '2026-09-10', '2026-12-31']) assert.equal(dates.isBookingDate(value), true, value);
});
test('calendar handles leap years, weekday alignment and year rollover', () => {
  const leap = dates.bookingCalendarDays('2028-02');
  assert.equal(leap.filter(Boolean).length, 29);
  assert.equal(leap.indexOf('2028-02-01'), 2);
  assert.equal(leap.length % 7, 0);
  assert.equal(dates.shiftBookingMonth('2026-12', 1), '2027-01');
  assert.equal(dates.shiftBookingMonth('2027-01', -1), '2026-12');
  assert.match(dates.bookingDateLabel('2026-09-10'), /Sep 10, 2026/);
});
test('clinic date uses Philippine midnight independently of device timezone', () => {
  const booking = load('lib/booking.ts', { './firebase': { alphastarApiBaseUrlCandidates: [] } });
  assert.equal(booking.clinicDate(new Date('2026-09-09T15:59:59Z')), '2026-09-09');
  assert.equal(booking.clinicDate(new Date('2026-09-09T16:00:00Z')), '2026-09-10');
});
test('picker blocks past days, selects a future day and closes', () => {
  const state = []; let cursor = 0; let chosen = '';
  const hooks = { ...React, useEffect() {}, useState(initial) { const id = cursor++; if (!(id in state)) state[id] = typeof initial === 'function' ? initial() : initial; return [state[id], value => { state[id] = value; }]; } };
  const Picker = load('components/BookingDatePicker.tsx', {
    react: hooks,
    'react-native': { View: 'View', Text: 'Text', Pressable: 'Pressable', StyleSheet: { create: value => value } },
    './AppIcon': 'Icon',
    '../lib/booking': { clinicDate: () => '2026-09-10' },
    '../lib/bookingDate': dates,
  }).default;
  const render = () => { cursor = 0; return Picker({ value: '2026-09-10', onChange: date => { chosen = date; } }); };
  const nodes = element => !element || typeof element !== 'object' ? [] : [element, ...React.Children.toArray(element.props?.children).flatMap(nodes)];
  let tree = nodes(render());
  assert.equal(tree.find(node => node.props?.accessibilityLabel?.startsWith('Preferred date')).props.accessibilityState.expanded, true);
  assert.equal(tree.find(node => node.props?.accessibilityLabel === dates.bookingDateLabel('2026-09-09')).props.disabled, true);
  assert.equal(tree.find(node => node.props?.accessibilityLabel === 'Previous month').props.disabled, true);
  const future = tree.find(node => node.props?.accessibilityLabel === dates.bookingDateLabel('2026-09-12'));
  assert.equal(future.props.disabled, false);
  future.props.onPress();
  assert.equal(chosen, '2026-09-12');
  assert.equal(nodes(render()).find(node => node.props?.accessibilityLabel?.startsWith('Preferred date')).props.accessibilityState.expanded, false);
});
