const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

const appSource = fs.readFileSync(path.join(__dirname, '../src/App.tsx'), 'utf8');
const appAst = ts.createSourceFile('App.tsx', appSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

function find(node, predicate) {
  if (predicate(node)) return node;
  return ts.forEachChild(node, child => find(child, predicate));
}

function namedFunction(source, name) {
  const ast = typeof source === 'string'
    ? ts.createSourceFile('module.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX) : source;
  const node = find(ast, item => ts.isFunctionDeclaration(item) && item.name?.text === name);
  assert.ok(node, `Missing function ${name}`);
  return node.getText(ast).replace(/^export\s+/, '');
}

function evaluate(source, context) {
  return vm.runInNewContext(ts.transpileModule(source, {
    compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: false },
  }).outputText, context);
}

function loadAddressModule(filename) {
  const module = { exports: {} };
  evaluate(fs.readFileSync(path.join(__dirname, '../src/lib', filename), 'utf8'), {
    module, exports: module.exports, AbortController, setTimeout, clearTimeout,
    require(name) {
      assert.equal(name, './phlpostPostalCodes');
      return loadAddressModule('phlpostPostalCodes.ts');
    },
  });
  return module.exports;
}

const address = loadAddressModule('philippineAddress.ts');
const province = { code: '0405800000', name: 'Rizal' };
const otherProvince = { code: '0403400000', name: 'Laguna' };
const city = { code: '0405808000', name: 'Rodriguez', provinceCode: province.code };
const otherCity = { code: '0403428000', name: 'Santa Rosa', provinceCode: otherProvince.code };
const antipolo = { code: '0405802000', name: 'City of Antipolo', provinceCode: province.code };
const barangay = { code: '0405808010', name: 'San Jose', cityCode: city.code };
const antipoloBarangay = { code: '0405802010', name: 'Mayamot', cityCode: antipolo.code };
const completeProfile = {
  userId: 'patient-one', fullName: 'Sample Patient', contactNumber: '09123456789',
  houseNumber: '15', street: 'Mabini Street', village: 'Kasiglahan Village',
  province: province.name, provinceCode: province.code, city: city.name, cityCode: city.code,
  barangay: barangay.name, barangayCode: barangay.code, zipCode: '1860',
};

function componentRuntime(profile = completeProfile) {
  const state = [];
  let cursor = 0;
  let dirty = true;
  let scheduledEffects = [];
  const requests = [];
  const saved = [];
  const hooks = {
    useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial;
      return [state[index], value => {
        const next = typeof value === 'function' ? value(state[index]) : value;
        if (!Object.is(next, state[index])) { state[index] = next; dirty = true; }
      }];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = { current: initial };
      return state[index];
    },
    useEffect(callback, dependencies) {
      const index = cursor++;
      const previous = state[index];
      if (!previous || dependencies.some((value, i) => !Object.is(value, previous.dependencies[i]))) {
        scheduledEffects.push(() => {
          previous?.cleanup?.();
          state[index] = { dependencies, cleanup: callback() };
        });
      }
    },
  };
  function request(kind, parent) {
    const value = { kind, parent };
    value.promise = new Promise((resolve, reject) => Object.assign(value, { resolve, reject }));
    requests.push(value);
    return value.promise;
  }
  const requirements = find(appAst, node => ts.isVariableDeclaration(node) && node.name.getText(appAst) === 'homeAddressRequirements');
  const context = {
    React, ...hooks, ...address,
    usePatientDraft(uid, form, initial) {
      const [value, setter] = hooks.useState(initial);
      return [value, setter, (next, expected) => setter(current => !expected || current === expected ? next : current), true];
    },
    View: 'View', Text: 'Text', Pressable: 'Pressable', Modal: 'Modal', AppIcon: 'AppIcon',
    Field: 'Field', ProfileLocationField: 'ProfileLocationField', PrimaryButton: 'PrimaryButton',
    styles: {}, setTimeout: () => 0, clearTimeout() {},
    Keyboard: { dismiss() {} },
    BackHandler: { addEventListener: () => ({ remove() {} }) },
    getPhilippineProvinces: () => request('provinces'),
    getCitiesAndMunicipalities: parent => request('cities', parent),
    getBarangays: parent => request('barangays', parent),
  };
  evaluate(`const ${requirements.getText(appAst)};\n${namedFunction(appAst, 'profileDetailsSnapshot')}\n${namedFunction(appAst, 'ProfileDetailsForm')}`, context);
  const props = { profile: { ...profile }, email: 'patient@example.test', onBack() {}, async onSave(value) { saved.push(value); } };
  const nodes = element => !element || typeof element !== 'object' ? []
    : [element, ...React.Children.toArray(element.props?.children).flatMap(nodes)];
  const r = {
    requests, saved, props,
    render() {
      let tree;
      for (let pass = 0; pass < 40; pass++) {
        dirty = false;
        cursor = 0;
        tree = nodes(context.ProfileDetailsForm(props));
        const effects = scheduledEffects;
        scheduledEffects = [];
        effects.forEach(run => run());
        if (!dirty) return tree;
      }
      assert.fail('Profile form did not settle');
    },
    field(label) {
      const item = r.render().find(node => ['Field', 'ProfileLocationField'].includes(node.type) && node.props.label === label);
      assert.ok(item, `Missing form field ${label}`);
      return item.props;
    },
    submit() { return r.render().find(node => node.type === 'PrimaryButton').props; },
    latest(kind, parent) { return requests.filter(item => item.kind === kind && (parent === undefined || item.parent === parent)).at(-1); },
    async flush() {
      for (let i = 0; i < 3; i++) { await new Promise(setImmediate); r.render(); }
    },
    async resolve(kind, parent, rows) {
      const pending = r.latest(kind, parent);
      assert.ok(pending, `Missing ${kind} request for ${parent}`);
      pending.resolve(rows);
      await r.flush();
    },
    async loadComplete() {
      r.render();
      await r.resolve('provinces', undefined, [province, otherProvince]);
      await r.resolve('cities', province.code, [city, antipolo]);
      await r.resolve('barangays', city.code, [barangay]);
    },
  };
  return r;
}

test('changing province clears dependent fields immediately and ignores a late city response', async () => {
  const r = componentRuntime();
  r.render();
  await r.resolve('provinces', undefined, [province, otherProvince]);
  const oldCities = r.latest('cities', province.code);
  r.field('Province / State').onSelect(otherProvince);
  assert.equal(r.field('City / Municipality').value, '');
  assert.equal(r.field('Barangay').value, '');
  assert.equal(r.field('ZIP code').value, '');
  assert.equal(r.field('City / Municipality').options.length, 0);
  assert.equal(r.submit().disabled, true);
  await r.resolve('cities', otherProvince.code, [otherCity]);
  oldCities.resolve([city, antipolo]);
  await r.flush();
  assert.deepEqual(Array.from(r.field('City / Municipality').options, row => row.code), [otherCity.code]);
  assert.equal(r.field('Province / State').value, otherProvince.name);
});

test('changing city clears barangay and ignores a late response from the previous city', async () => {
  const r = componentRuntime();
  r.render();
  await r.resolve('provinces', undefined, [province, otherProvince]);
  await r.resolve('cities', province.code, [city, antipolo]);
  const oldBarangays = r.latest('barangays', city.code);
  r.field('City / Municipality').onSelect(antipolo);
  assert.equal(r.field('Barangay').value, '');
  assert.equal(r.field('Barangay').options.length, 0);
  assert.equal(r.field('ZIP code').value, '', 'An unknown Antipolo locality should not inherit the previous city ZIP');
  await r.resolve('barangays', antipolo.code, [antipoloBarangay]);
  oldBarangays.resolve([barangay]);
  await r.flush();
  assert.deepEqual(Array.from(r.field('Barangay').options, row => row.code), [antipoloBarangay.code]);
  r.field('Barangay').onSelect(antipoloBarangay);
  assert.equal(r.field('ZIP code').value, '1871');
});

test('a known province/city mismatch cannot be saved from an existing patient profile', async () => {
  const r = componentRuntime({ ...completeProfile, city: otherCity.name, cityCode: otherCity.code });
  r.render();
  await r.resolve('provinces', undefined, [province, otherProvince]);
  await r.resolve('cities', province.code, [city, antipolo]);
  r.submit().onPress();
  await r.flush();
  assert.equal(r.saved.length, 0);
  assert.match(r.field('City / Municipality').fieldError, /Rizal/);
  assert.equal(r.latest('barangays', otherCity.code), undefined);
});

test('a barangay from another city is rejected and selecting the current parents preserves address details', async () => {
  const r = componentRuntime({ ...completeProfile, barangay: antipoloBarangay.name, barangayCode: antipoloBarangay.code });
  await r.loadComplete();
  r.submit().onPress();
  await r.flush();
  assert.equal(r.saved.length, 0);
  assert.match(r.field('Barangay').fieldError, /Rodriguez/);

  r.field('Barangay').onSelect(barangay);
  r.field('Province / State').onSelect(province);
  r.field('City / Municipality').onSelect(city);
  assert.equal(r.field('City / Municipality').value, city.name);
  assert.equal(r.field('Barangay').value, barangay.name);
  assert.equal(r.field('ZIP code').value, '1860');
  r.submit().onPress();
  await r.flush();
  assert.equal(r.saved.length, 1);
});

test('the village is required, persisted separately, and included in the complete address', async () => {
  const r = componentRuntime();
  await r.loadComplete();
  const villageField = r.field('Village / Subdivision');
  assert.equal(villageField.floatingLabel, true);
  assert.doesNotMatch(villageField.label, /\(required\)|\(optional\)/i);
  assert.doesNotMatch(villageField.placeholder || '', /\(required\)/i);
  villageField.onChangeText('  Green Meadows  ');
  r.field('Landmark (optional)').onChangeText('Health center');
  r.submit().onPress();
  await r.flush();
  assert.equal(r.saved.length, 1);
  assert.equal(r.saved[0].village, 'Green Meadows');
  assert.equal(r.saved[0].address, '15, Mabini Street, Green Meadows, Near Health center, San Jose, Rodriguez, Rizal, 1860');
  assert.equal(r.saved[0].email, 'patient@example.test');

  r.field('Village / Subdivision').onChangeText('   ');
  assert.equal(r.field('Village / Subdivision').error, 'This field is required.');
  r.submit().onPress();
  await r.flush();
  assert.equal(r.saved.length, 1);

  r.field('Village / Subdivision').onChangeText('Blue Meadows');
  assert.equal(r.field('Village / Subdivision').error, undefined);
  r.submit().onPress();
  await r.flush();
  assert.equal(r.saved.length, 2);
  assert.equal(r.saved[1].village, 'Blue Meadows');
  assert.match(r.saved[1].address, /Blue Meadows/);
});

test('a manually corrected ZIP survives street and village edits but changing city resets it', async () => {
  const r = componentRuntime();
  await r.loadComplete();
  r.field('ZIP code').onChangeText('1999');
  r.field('Street').onChangeText('New Street');
  r.field('Village / Subdivision').onChangeText('Another Village');
  r.field('Barangay').onSelect(barangay);
  assert.equal(r.field('ZIP code').value, '1999');
  r.submit().onPress();
  await r.flush();
  assert.equal(r.saved[0].zipCode, '1999');
  r.field('City / Municipality').onSelect(antipolo);
  assert.equal(r.field('ZIP code').value, '');
  await r.resolve('barangays', antipolo.code, [antipoloBarangay]);
  r.field('Barangay').onSelect(antipoloBarangay);
  assert.equal(r.field('ZIP code').value, '1871');
});

test('village and structured address fields reach the shared patient profile and legacy mirror', async () => {
  const apiSource = fs.readFileSync(path.join(__dirname, '../src/lib/api.ts'), 'utf8');
  const writes = [];
  const context = {
    patch: async (location, token, value) => { writes.push({ location, token, value, store: 'rtdb' }); return value; },
    patchFirestoreDocument: async (location, token, value) => { writes.push({ location, token, value, store: 'firestore' }); return value; },
  };
  evaluate(['savePatientProfileFields', 'updateProfile'].map(name => namedFunction(apiSource, name)).join('\n'), context);
  const session = { uid: 'patient-one', idToken: 'test-token' };
  const result = await context.updateProfile(session, { ...completeProfile, userId: 'wrong-owner' });
  assert.equal(writes.length, 2);
  for (const write of writes) {
    assert.equal(write.location, 'patientProfiles/patient-one');
    assert.equal(write.value.userId, session.uid);
    assert.equal(write.value.village, completeProfile.village);
    assert.equal(write.value.zipCode, completeProfile.zipCode);
    assert.equal(write.value.cityCode, completeProfile.cityCode);
  }
  assert.equal(result.village, completeProfile.village);
});

test('unchanged profile stays disabled through lookups, whitespace edits and reverting a change', async () => {
  const r = componentRuntime();
  await r.loadComplete();
  assert.equal(r.submit().disabled, true);
  r.submit().onPress();
  await r.flush();
  assert.equal(r.saved.length, 0);
  r.field('Full name').onChangeText(`  ${completeProfile.fullName}  `);
  assert.equal(r.submit().disabled, true);
  r.field('Village / Subdivision').onChangeText('New Village');
  assert.equal(r.submit().disabled, false);
  r.field('Village / Subdivision').onChangeText(completeProfile.village);
  assert.equal(r.submit().disabled, true);
});

test('known ZIP keeps its value and remains editable without the suggestion explanation', async () => {
  const r = componentRuntime();
  await r.loadComplete();
  assert.equal(r.field('ZIP code').value, '1860');
  const text = r.render().filter(node => node.type === 'Text').map(node => node.props.children).join(' ');
  assert.doesNotMatch(text, /Suggested ZIP|You can correct it if your postal area/);
  r.field('ZIP code').onChangeText('1999');
  assert.equal(r.field('ZIP code').value, '1999');
});

test('Profile Details removes the generic ZIP suggestion paragraph without leaving a blank hint', () => {
  assert.doesNotMatch(namedFunction(appAst, 'ProfileDetailsForm'), /Select your province and city for a ZIP suggestion|If none is available, enter the 4-digit ZIP/);
  for (const override of [
    { province: '', provinceCode: '', city: '', cityCode: '', barangay: '', barangayCode: '', zipCode: '' },
    { province: 'Fixture province', city: 'Fixture city', zipCode: '' },
    { province: 'Fixture province', city: 'Fixture city', zipCode: '1234' },
  ]) {
    const r = componentRuntime({ ...completeProfile, ...override });
    const text = r.render().filter(node => node.type === 'Text').map(node => node.props.children).join(' ');
    assert.doesNotMatch(text, /ZIP suggestion|If none is available|several postal areas/);
    const zip = r.field('ZIP code');
    assert.equal(zip.keyboardType, 'number-pad'); assert.equal(zip.maxLength, 4);
    assert.equal(zip.placeholder, '4-digit postal code');
    assert.equal(zip.value, override.zipCode);
    zip.onChangeText('12a34');
    assert.equal(r.field('ZIP code').value, '1234');
    assert.equal(r.field('ZIP code').error, undefined);
    r.field('ZIP code').onChangeText('12');
    assert.equal(r.field('ZIP code').error, 'Enter a valid 4-digit ZIP code.');
  }
});

test('removing the generic ZIP paragraph preserves the warning for an ambiguous postal area', () => {
  const profile = { ...completeProfile, city: antipolo.name, cityCode: antipolo.code, barangay: '', barangayCode: '', village: 'Fixture village', zipCode: '' };
  assert.equal(address.resolvePhilippinePostalCode(profile).scope, 'ambiguous');
  const r = componentRuntime(profile);
  const text = r.render().filter(node => node.type === 'Text').map(node => node.props.children).join(' ');
  assert.match(text, /This city has several postal areas/);
  assert.doesNotMatch(text, /Select your province and city for a ZIP suggestion/);
  assert.equal(r.field('ZIP code').value, '', 'Do not choose an inaccurate ZIP automatically');
});

test('saving establishes the new baseline and prevents repeat saves or rapid double taps', async () => {
  const r = componentRuntime();
  await r.loadComplete();
  let completeSave;
  r.props.onSave = value => {
    r.saved.push(value);
    return new Promise(resolve => { completeSave = resolve; });
  };
  r.field('Full name').onChangeText('Updated Patient');
  const button = r.submit();
  assert.equal(button.disabled, false);
  button.onPress();
  button.onPress();
  assert.equal(r.saved.length, 1);
  assert.equal(r.submit().disabled, true);
  completeSave();
  await r.flush();
  assert.equal(r.submit().disabled, true);
  r.submit().onPress();
  assert.equal(r.saved.length, 1);
  r.field('Full name').onChangeText('Another Name');
  assert.equal(r.submit().disabled, false);
  r.field('Full name').onChangeText('Updated Patient');
  assert.equal(r.submit().disabled, true);
});

test('a failed save remains retryable and editing during a save is not silently marked saved', async () => {
  const r = componentRuntime();
  await r.loadComplete();
  r.field('Landmark (optional)').onChangeText('New Landmark');
  r.props.onSave = async () => { throw new Error('Network unavailable'); };
  r.submit().onPress();
  await r.flush();
  assert.equal(r.submit().disabled, false);
  let completeSave;
  r.props.onSave = value => { r.saved.push(value); return new Promise(resolve => { completeSave = resolve; }); };
  r.submit().onPress();
  r.field('Landmark (optional)').onChangeText('Later Edit');
  completeSave();
  await r.flush();
  assert.equal(r.saved[0].landmark, 'New Landmark');
  assert.equal(r.field('Landmark (optional)').value, 'Later Edit');
  assert.equal(r.submit().disabled, false);
});
