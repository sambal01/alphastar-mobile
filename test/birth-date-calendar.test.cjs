const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const compile = source => ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText;
function load(file, imports = {}, globals = {}) {
  const mod = { exports: {} };
  vm.runInNewContext(compile(fs.readFileSync(file, 'utf8')), {
    module: mod, exports: mod.exports, Date, ...globals, require(name) {
      if (name === 'react' || name.startsWith('react/')) return require(name);
      assert.ok(name in imports, `Unexpected import: ${name}`);
      return imports[name];
    },
  });
  return mod.exports;
}
const dates = load('src/lib/bookingDate.ts');
const birth = load('src/lib/birthDateCalendar.ts', { './bookingDate': dates });
const theme = load('src/theme/layout.ts');
const flatten = style => Object.assign({}, ...(Array.isArray(style) ? style.flat(Infinity) : [style]).filter(Boolean));

test('DOB limits include today and the original 120-year range, not impossible or future dates', () => {
  const today = '2026-10-07';
  assert.equal(birth.birthDateBounds(today).minimum, '1906-01-01');
  for (const value of ['1906-01-01', '2000-02-29', today]) assert.equal(birth.isAllowedBirthDate(value, today), true, value);
  for (const value of ['1905-12-31', '2026-10-08', '2026-02-29', '2001-02-29', '2000-2-01', '', 'bad']) assert.equal(birth.isAllowedBirthDate(value, today), false, value);
});

test('changing years or months clamps leap days and short months without overflowing', () => {
  assert.equal(birth.birthDateInMonth('2000-02-29', '2001-02', '2026-10-07'), '2001-02-28');
  assert.equal(birth.birthDateInMonth('2000-02-29', '2004-02', '2026-10-07'), '2004-02-29');
  assert.equal(birth.birthDateInMonth('2000-01-31', '2000-04', '2026-10-07'), '2000-04-30');
  assert.equal(birth.birthDateInMonth('2000-12-31', '2026-12', '2026-10-07'), '2026-10-07');
  assert.equal(birth.birthDateInMonth('2000-12-31', '1905-12', '2026-10-07'), '1906-01-01');
});

test('a blank or invalid birthday is only seeded, with no assumed date saved; header is timezone independent', () => {
  assert.equal(birth.initialBirthDate('2000-05-17', '2026-10-07'), '2000-05-17');
  for (const value of ['', 'bad', '2026-10-08']) assert.equal(birth.initialBirthDate(value, '2026-10-07'), '2008-10-07');
  assert.equal(birth.initialBirthDate('', '2028-02-29'), '2010-02-28');
  assert.equal(birth.birthDateHeader('2026-10-04'), 'Sun, Oct 4');
  assert.equal(birth.birthDateHeader('2026-10-07'), 'Wed, Oct 7');
  assert.equal(birth.birthDateHeader('2000-02-29'), 'Tue, Feb 29');
  assert.equal(birth.birthDateHeader('bad'), 'Choose a date');
});

async function fixture(options = {}) {
  const calls = [], handlers = new Set(), timers = new Set(), scrolls = [];
  let today = options.today || '2026-10-07';
  const viewport = options.viewport || { width: 360, height: 800 };
  const insets = options.insets || { top: 24, bottom: 16, left: 0, right: 0 };
  const FlatList = React.forwardRef(function FlatList(props, ref) {
    React.useImperativeHandle(ref, () => ({ scrollToOffset: value => scrolls.push(value) }), []);
    return React.createElement('List', props, props.data.map((item, index) => React.createElement(React.Fragment, { key: props.keyExtractor(item) }, props.renderItem({ item, index }))));
  });
  const native = {
    FlatList, Pressable: 'Button', ScrollView: 'Scroll', Text: 'Text', View: 'View',
    Modal: ({ visible, ...props }) => visible ? React.createElement('Modal', props) : null,
    StyleSheet: { create: style => style }, useWindowDimensions: () => viewport,
    AppState: { addEventListener(_, handler) { handlers.add(handler); return { remove() { handlers.delete(handler); } }; } },
  };
  const privacy = load('src/components/PatientPrivacyBoundary.tsx', { 'react-native': native });
  const Calendar = load('src/components/PatientBirthDateCalendar.tsx', {
    'react-native': native,
    'react-native-safe-area-context': { useSafeAreaInsets: () => insets },
    './AppIcon': { __esModule: true, default: 'Icon' },
    './PatientPrivacyBoundary': privacy,
    '../lib/booking': { clinicDate: () => today },
    '../lib/bookingDate': dates, '../lib/birthDateCalendar': birth, '../theme/layout': theme,
  }, { setInterval(handler) { timers.add(handler); return handler; }, clearInterval(handler) { timers.delete(handler); } }).default;
  let Component = Calendar;
  if (options.field) {
    const app = fs.readFileSync('src/App.tsx', 'utf8');
    const ast = ts.createSourceFile('App.tsx', app, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const declaration = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'DateOfBirthPicker');
    assert.ok(declaration, 'actual SMPE birthday field exists');
    const mod = { exports: {} };
    vm.runInNewContext(compile(declaration.getText(ast) + '\nmodule.exports = DateOfBirthPicker;'), {
      module: mod, exports: mod.exports, Date, useState: React.useState, View: 'View', Pressable: 'Button', Text: 'Text', AppIcon: 'Icon',
      PatientBirthDateCalendar: Calendar, isBookingDate: dates.isBookingDate,
      Keyboard: { dismiss() { calls.push(['dismissKeyboard']); } }, styles: {}, require,
    });
    Component = mod.exports;
  }
  const props = { visible: options.visible ?? true, value: options.value ?? '2000-10-04',
    onCancel() { calls.push(['cancel']); }, onConfirm(value) { calls.push(['confirm', value]); },
    onChange(value) { calls.push(['change', value]); }, error: options.error,
  };
  let covered = false, tree;
  const render = () => React.createElement(privacy.default, { covered }, React.createElement(Component, props));
  await act(() => { tree = create(render()); });
  return {
    tree, calls, handlers, timers, scrolls, viewport, insets,
    text: () => tree.root.findAllByType('Text').map(node => [node.props.children].flat(Infinity).join('')).join('\n'),
    button(label) { return tree.root.findAllByType('Button').find(node => node.props.accessibilityLabel === label); },
    async tap(label) { const button = this.button(label); assert.ok(button, `Button ${label} exists`); await act(() => button.props.onPress()); },
    async update(next) { Object.assign(props, next); await act(() => tree.update(render())); },
    async privacy(value) { covered = value; await act(() => tree.update(render())); },
    async resume(date) { today = date || today; await act(() => { for (const handler of handlers) handler('active'); }); },
    async midnight(date) { today = date; await act(() => { for (const timer of timers) timer(); }); },
    liveDate(date) { today = date; },
    async close() { await act(() => tree.unmount()); assert.equal(timers.size, 0); assert.equal(handlers.size, 0); },
  };
}

test('calendar uses Alphastar teal, circular selected day, full month title and Cancel/OK', async () => {
  const f = await fixture({ value: '2026-10-04' });
  assert.match(f.text(), /Sun, Oct 4/); assert.match(f.text(), /October 2026/);
  const header = f.button('Choose birth year').parent;
  assert.equal(flatten(header.props.style).backgroundColor, theme.colors.accent);
  const day = f.button('2026-10-04');
  assert.equal(day.props.accessibilityState.selected, true);
  const circle = flatten(day.findByType('View').props.style);
  assert.equal(circle.backgroundColor, theme.colors.accent); assert.equal(circle.width, circle.height); assert.equal(circle.borderRadius, circle.width / 2);
  assert.ok(f.button('Cancel birth date selection')); assert.ok(f.button('Confirm birth date'));
  assert.deepEqual(f.calls, []); await f.close();
});

test('October 2008 keeps all seven weekday columns aligned, with October 8 under Wednesday', async () => {
  const f = await fixture({ value: '2008-10-08' });
  const selected = f.button('2008-10-08');
  const week = selected.parent;
  assert.equal(week.children.length, 7, 'each week is its own seven-cell row, not a wrapping grid');
  assert.equal(week.children.indexOf(selected), 3, 'Wednesday is the fourth column');
  assert.deepEqual(week.children.map(cell => cell.props.accessibilityLabel ?? null),
    ['2008-10-05', '2008-10-06', '2008-10-07', '2008-10-08', '2008-10-09', '2008-10-10', '2008-10-11']);
  const weekdays = f.tree.root.findAllByType('View').find(node =>
    node.children.length === 7 && node.children.every(child => child.type === 'Text'));
  assert.ok(weekdays, 'weekday labels have a dedicated seven-column row');
  assert.deepEqual(weekdays.children.map(node => node.props.children), ['S', 'M', 'T', 'W', 'T', 'F', 'S']);
  await f.close();
});

test('calendar columns share the full width without percentage rounding, including narrow and fractional phone widths', async () => {
  for (const width of [320, 360, 375.5, 393, 411.428571, 768]) {
    const f = await fixture({ value: '2008-10-08', viewport: { width, height: 800, fontScale: 1.3 },
      insets: { top: 24, bottom: 16, left: 5, right: 9 } });
    const scroll = f.tree.root.findByType('Scroll');
    const body = flatten(scroll.props.contentContainerStyle);
    assert.ok(body.paddingHorizontal >= 12, 'both sides retain equal inset spacing');
    const weekdayRow = f.tree.root.findAllByType('View').find(node =>
      node.children.length === 7 && node.children.every(child => child.type === 'Text'));
    assert.ok(weekdayRow);
    const rows = [...new Set(f.tree.root.findAllByType('Button')
      .filter(node => /^2008-10-\d\d$/.test(node.props.accessibilityLabel)).map(node => node.parent))];
    assert.equal(rows.length, 5);
    for (const row of [weekdayRow, ...rows]) {
      const rowStyle = flatten(row.props.style);
      assert.equal(rowStyle.flexDirection, 'row');
      assert.notEqual(rowStyle.flexWrap, 'wrap', 'a week must never wrap into another row');
      assert.equal(row.children.length, 7);
      for (const cell of row.children) {
        const cellStyle = flatten(cell.props.style);
        assert.equal(cellStyle.flex, 1, 'all seven columns receive the same available width');
        assert.equal(cellStyle.minWidth, 0);
        assert.equal(cellStyle.width, undefined, 'percentage widths must not round beyond the row width');
        if (cell.props.accessibilityLabel) {
          const day = new Date(`${cell.props.accessibilityLabel}T00:00:00Z`).getUTCDay();
          assert.equal(row.children.indexOf(cell), day);
          const text = cell.findByType('Text');
          assert.equal(text.props.numberOfLines, 1);
          assert.equal(text.props.adjustsFontSizeToFit, true);
        }
      }
    }
    await f.close();
  }
});

test('every month keeps leading and trailing empty cells in the correct seven-column weeks', async () => {
  const f = await fixture({ value: '2008-01-08' });
  for (const year of [2000, 2001, 2008, 2026]) {
    for (let month = 1; month <= 12; month++) {
      const key = `${year}-${String(month).padStart(2, '0')}`;
      if (key > '2026-10') continue;
      await f.update({ value: `${key}-01` });
      const firstWeek = f.button(`${key}-01`).parent;
      const rows = firstWeek.parent.children.filter(node =>
        node.type === 'View' && node.children.some(child => child.props.accessibilityLabel?.startsWith(key)));
      const actual = rows.flatMap(row => {
        assert.equal(row.children.length, 7);
        return row.children.map(cell => cell.props.accessibilityLabel ?? null);
      });
      assert.deepEqual(actual, Array.from(dates.bookingCalendarDays(key)), key);
    }
  }
  await f.close();
});

test('tapping the header year opens an ascending scrollable list and highlights the selected year', async () => {
  const f = await fixture(); await f.tap('Choose birth year');
  const list = f.tree.root.findByType('List');
  assert.equal(list.props.data.length, 121); assert.equal(list.props.data[0], 1906); assert.equal(list.props.data[120], 2026);
  assert.equal(f.button('Choose birth year').props.accessibilityState.expanded, true);
  assert.equal(f.button('Select 2000').props.accessibilityState.selected, true);
  const selected = flatten(f.button('Select 2000').findByType('Text').props.style);
  const normal = flatten(f.button('Select 1999').findByType('Text').props.style);
  assert.equal(selected.color, theme.colors.accent); assert.ok(selected.fontSize > normal.fontSize);
  assert.equal(list.props.getItemLayout(undefined, 94).offset, 94 * 52);
  assert.ok(list.props.initialScrollIndex > 85 && list.props.initialScrollIndex < 95);
  await act(() => list.props.onLayout()); assert.ok(f.scrolls[0].offset > 0);
  await f.tap('Select 1999'); assert.match(f.text(), /October 1999/);
  assert.equal(f.tree.root.findAllByType('List').length, 0); assert.equal(f.button('1999-10-04').props.accessibilityState.selected, true);
  assert.deepEqual(f.calls, []); await f.tap('Confirm birth date'); assert.deepEqual(f.calls, [['confirm', '1999-10-04']]); await f.close();
});

test('year header toggles back to days and the large date header also restores the calendar', async () => {
  const f = await fixture(); await f.tap('Choose birth year'); await f.tap('Choose birth year');
  assert.equal(f.tree.root.findAllByType('List').length, 0);
  await f.tap('Choose birth year'); await f.tap('Show calendar days');
  assert.equal(f.tree.root.findAllByType('List').length, 0); assert.deepEqual(f.calls, []); await f.close();
});

test('day selection stays pending until OK, including a rapid select-and-OK event', async () => {
  const f = await fixture(); await f.tap('2000-10-05'); assert.deepEqual(f.calls, []);
  assert.equal(f.button('2000-10-05').props.accessibilityState.selected, true);
  await act(() => { f.button('2000-10-06').props.onPress(); f.button('Confirm birth date').props.onPress(); });
  assert.deepEqual(f.calls, [['confirm', '2000-10-06']]); await f.close();
});

test('Cancel and hardware Back never confirm; reopening resets unsaved changes to the original birthday', async () => {
  const f = await fixture(); await f.tap('2000-10-05'); await f.tap('Cancel birth date selection');
  await f.update({ visible: false }); await f.update({ visible: true });
  assert.equal(f.button('2000-10-04').props.accessibilityState.selected, true);
  await f.tap('Choose birth year'); await act(() => f.tree.root.findByType('Modal').props.onRequestClose());
  assert.deepEqual(f.calls, [['cancel'], ['cancel']]); await f.close();
});

test('choosing a non-leap year adjusts February 29 to February 28; choosing current year cannot select a future birthday', async () => {
  const f = await fixture({ value: '2000-02-29' }); await f.tap('Choose birth year'); await f.tap('Select 2001');
  assert.equal(f.button('2001-02-28').props.accessibilityState.selected, true);
  await f.tap('Confirm birth date'); assert.deepEqual(f.calls, [['confirm', '2001-02-28']]);
  await f.update({ value: '2000-12-31' }); await f.tap('Choose birth year'); await f.tap('Select 2026');
  assert.equal(f.button('2026-10-07').props.accessibilityState.selected, true);
  await f.tap('Confirm birth date'); assert.deepEqual(f.calls[1], ['confirm', '2026-10-07']); await f.close();
});

test('future days/months and month navigation beyond the birthday limits are disabled and guarded', async () => {
  const f = await fixture({ value: '2026-10-04' });
  assert.equal(f.button('2026-10-08').props.disabled, true); await f.tap('2026-10-08');
  assert.equal(f.button('2026-10-04').props.accessibilityState.selected, true);
  assert.equal(f.button('Next month').props.disabled, true); await f.tap('Next month'); assert.match(f.text(), /October 2026/);
  await f.tap('Choose birth month'); assert.equal(f.button('Select November').props.disabled, true);
  await f.tap('Select February'); assert.equal(f.button('2026-02-04').props.accessibilityState.selected, true);
  await f.update({ value: '1906-01-01' }); assert.equal(f.button('Previous month').props.disabled, true);
  await f.tap('Previous month'); assert.match(f.text(), /January 1906/);
  await f.tap('Next month'); assert.match(f.text(), /February 1906/);
  assert.deepEqual(f.calls, []); await f.close();
});

test('opening an empty birthday shows the existing adult starting year without saving anything', async () => {
  const f = await fixture({ value: '' });
  assert.equal(f.button('2008-10-07').props.accessibilityState.selected, true);
  await f.tap('Cancel birth date selection'); assert.deepEqual(f.calls, [['cancel']]); await f.close();
});

test('minimizing/resuming preserves pending selection and year view while the modal receives its privacy cover', async () => {
  const f = await fixture(); await f.tap('2000-10-05'); await f.tap('Choose birth year');
  await f.privacy(true);
  assert.equal(f.tree.root.findAllByProps({ accessibilityLabel: 'Patient privacy cover' }).length, 2);
  await f.resume(); await f.privacy(false);
  assert.equal(f.tree.root.findAllByProps({ accessibilityLabel: 'Patient privacy cover' }).length, 0);
  assert.equal(f.button('Choose birth year').props.accessibilityState.expanded, true);
  await f.tap('Show calendar days'); assert.equal(f.button('2000-10-05').props.accessibilityState.selected, true);
  await f.tap('Confirm birth date'); assert.deepEqual(f.calls, [['confirm', '2000-10-05']]); await f.close();
});

test('date rollover updates limits; stale year-boundary selection is never confirmed', async () => {
  const f = await fixture({ value: '2026-10-07' }); assert.equal(f.button('2026-10-08').props.disabled, true);
  await f.midnight('2026-10-08'); assert.equal(f.button('2026-10-08').props.disabled, false);
  await f.update({ value: '1906-01-01' }); f.liveDate('2027-01-01'); await f.tap('Confirm birth date');
  assert.deepEqual(f.calls, []); assert.match(f.text(), /January 2009/);
  await f.tap('Confirm birth date'); assert.deepEqual(f.calls, [['confirm', '2009-01-01']]); await f.close();
});

test('hidden modal does not poll or subscribe; closing cleans up its timer and AppState listener', async () => {
  const f = await fixture({ visible: false }); assert.equal(f.timers.size, 0); assert.equal(f.handlers.size, 0);
  await f.update({ visible: true }); assert.equal(f.timers.size, 1); assert.equal(f.handlers.size, 1);
  await f.update({ visible: false }); assert.equal(f.timers.size, 0); assert.equal(f.handlers.size, 0); await f.close();
});

test('small portrait and landscape dialogs keep header/footer visible and scroll their calendar body', async () => {
  for (const viewport of [{ width: 320, height: 568 }, { width: 640, height: 320 }]) {
    const f = await fixture({ viewport });
    const dialog = f.tree.root.findAllByType('View').find(node => node.props.accessibilityViewIsModal);
    const dialogStyle = flatten(dialog.props.style);
    const views = dialog.findAllByType('View');
    const headerHeight = flatten(f.button('Choose birth year').parent.props.style).height;
    const bodyHeight = flatten(f.tree.root.findByType('Scroll').parent.props.style).height;
    const footer = views.find(node => flatten(node.props.style).height === 64);
    assert.ok(footer); assert.ok(headerHeight + bodyHeight + 64 <= dialogStyle.maxHeight);
    assert.ok(dialogStyle.width <= viewport.width - f.insets.left - f.insets.right - 32);
    assert.ok(flatten(f.button('Choose birth year').props.style).minHeight >= 44);
    await f.tap('Choose birth year'); assert.equal(f.tree.root.findByType('List').props.getItemLayout(undefined, 0).length, 52);
    await f.close();
  }
});

test('real SMPE birthday field dismisses the keyboard, commits only on OK and closes on Cancel/Back', async () => {
  const f = await fixture({ field: true, value: '2000-10-04', error: 'Please check your date of birth.' });
  assert.equal(f.button('Date of Birth').props.accessibilityState.expanded, false);
  await f.tap('Date of Birth'); assert.equal(f.button('Date of Birth').props.accessibilityState.expanded, true);
  await f.tap('2000-10-05'); assert.deepEqual(f.calls, [['dismissKeyboard']]);
  await f.tap('Cancel birth date selection'); assert.equal(f.button('Date of Birth').props.accessibilityState.expanded, false);
  await f.tap('Date of Birth'); assert.equal(f.button('2000-10-04').props.accessibilityState.selected, true);
  await f.tap('2000-10-06'); await f.tap('Confirm birth date');
  assert.deepEqual(f.calls, [['dismissKeyboard'], ['dismissKeyboard'], ['change', '2000-10-06']]);
  assert.equal(f.button('Date of Birth').props.accessibilityState.expanded, false);
  await f.update({ value: '2000-10-06', error: undefined }); await f.tap('Date of Birth');
  assert.equal(f.button('2000-10-06').props.accessibilityState.selected, true);
  await act(() => f.tree.root.findByType('Modal').props.onRequestClose());
  assert.equal(f.button('Date of Birth').props.accessibilityState.expanded, false); await f.close();
});
