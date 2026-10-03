const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function runtime(fetchImpl = async () => { throw new Error('Unexpected network access'); }) {
  const modules = new Map();
  function load(filename) {
    if (modules.has(filename)) return modules.get(filename).exports;
    const module = { exports: {} };
    modules.set(filename, module);
    const source = fs.readFileSync(path.join(__dirname, '../src/lib', `${filename}.ts`), 'utf8');
    const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    vm.runInNewContext(compiled, {
      module, exports: module.exports, fetch: fetchImpl, AbortController, setTimeout, clearTimeout,
      require: name => name.startsWith('./') ? load(name.slice(2)) : require(name),
    });
    return module.exports;
  }
  return load('philippineAddress');
}

const ok = rows => ({ ok: true, json: async () => rows });

test('Metro Manila is selectable without mixing NCR districts or foreign cities into the city list', async () => {
  const api = runtime(async url => url.endsWith('/provinces')
    ? ok([{ code: '0405800000', name: 'Rizal' }])
    : ok([
      { code: '1380600000', name: 'City of Manila', type: 'City' },
      { code: '1381701000', name: 'Pateros', type: 'Mun' },
      { code: '1380601000', name: 'Tondo I/II', type: 'SubMun' },
      { code: '0405803000', name: 'Baras', type: 'Mun' },
    ]));
  assert.ok((await api.getPhilippineProvinces()).some(row => row.code === '1300000000'));
  const cities = await api.getCitiesAndMunicipalities('1300000000');
  assert.equal(cities.map(row => row.name).join(','), 'City of Manila,Pateros');
  assert.ok(cities.every(row => row.provinceCode === '1300000000'));
  assert.equal(api.normalizeLocationName('NCR'), api.normalizeLocationName('Metro Manila'));
  assert.equal(api.normalizeLocationName('National Capital Region (NCR)'), 'metromanila');
});

test('Manila barangays aggregate scoped districts and stay assigned to their city', async () => {
  const urls = [];
  const api = runtime(async url => {
    urls.push(url);
    if (url.includes('/regions/')) return ok([
      { code: '1380601000', name: 'Tondo I/II', type: 'SubMun' },
      { code: '1380610000', name: 'Malate', type: 'SubMun' },
      { code: '1380600000', name: 'City of Manila', type: 'City' },
    ]);
    if (url.includes('/1380601000/')) return ok([
      { code: '1380601002', name: 'Barangay 2' },
      { code: '1380610001', name: 'Wrong district' },
    ]);
    if (url.includes('/1380610000/')) return ok([{ code: '1380610001', name: 'Barangay 10' }]);
    throw new Error('Unscoped request');
  });
  const barangays = await api.getBarangays('1380600000');
  assert.equal(barangays.map(row => row.name).join(','), 'Barangay 2,Barangay 10');
  assert.ok(barangays.every(row => row.cityCode === '1380600000'));
  assert.equal(urls.length, 3);
  await api.getBarangays('1380600000');
  assert.equal(urls.length, 3, 'District requests should reuse the location cache');
});

test('Rizal cities use scoped endpoint and reject foreign parents and provider ZIPs', async () => {
  const urls = [];
  const api = runtime(async url => {
    urls.push(url);
    return ok([
      { code: '0405803000', name: 'Baras', zip_code: '1870' },
      { code: '0405806000', name: 'Cardona', zip_code: '1923' },
      { code: '0102801000', name: 'Adams' },
      { code: '0405804000', name: 'Conflicting parent', province_code: '0403400000' },
    ]);
  });
  const rows = await api.getCitiesAndMunicipalities('0405800000');
  assert.equal(urls[0], 'https://psgc.cloud/api/provinces/0405800000/cities-municipalities');
  assert.equal(rows.map(row => row.name).join(','), 'Baras,Cardona');
  assert.ok(rows.every(row => row.provinceCode === '0405800000' && row.zipCode === ''));
});

test('scoped highly urbanized cities remain available despite a distinct PSGC prefix', async () => {
  const api = runtime(async () => ok([{ code: '0330100000', name: 'City of Angeles' }, { code: '0305402000', name: 'Apalit' }]));
  const rows = await api.getCitiesAndMunicipalities('0305400000');
  assert.equal(rows.length, 2);
  assert.ok(rows.every(row => row.provinceCode === '0305400000'));
});

test('barangays remain within selected city and invalid parent codes never request all locations', async () => {
  let requests = 0;
  const api = runtime(async () => {
    requests++;
    return ok([{ code: '0405802004', name: 'Mayamot' }, { code: '0405805001', name: 'Other city' }]);
  });
  await assert.rejects(api.getCitiesAndMunicipalities(''), /Choose a province/);
  await assert.rejects(api.getBarangays('invalid'), /Choose a city/);
  assert.equal(requests, 0);
  const rows = await api.getBarangays('0405802000');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, 'Mayamot');
  assert.equal(rows[0].cityCode, '0405802000');
});

test('failed scoped lookup retries without a nationwide fallback or poisoning cache', async () => {
  let attempts = 0;
  const api = runtime(async url => {
    assert.equal(url, 'https://psgc.cloud/api/provinces/0405800000/cities-municipalities');
    attempts++;
    return attempts === 1 ? { ok: false } : ok([{ code: '0405803000', name: 'Baras' }]);
  });
  await assert.rejects(api.getCitiesAndMunicipalities('0405800000'), /could not be loaded/);
  assert.equal((await api.getCitiesAndMunicipalities('0405800000')).length, 1);
  await api.getCitiesAndMunicipalities('0405800000');
  assert.equal(attempts, 2);
});

test('all single-code Rizal municipalities use official PHLPost ZIPs including known provider errors', () => {
  const api = runtime();
  const expected = { Angono: '1930', Baras: '1970', Binangonan: '1940', Cainta: '1900', Cardona: '1950', 'Jala-Jala': '1990', Morong: '1960', Pililla: '1910', Rodriguez: '1860', 'San Mateo': '1850', Tanay: '1980', Teresa: '1880', Taytay: '1920', Montalban: '1860' };
  for (const [city, zipCode] of Object.entries(expected)) {
    const result = api.resolvePhilippinePostalCode({ province: 'Rizal', city });
    assert.equal(result.zipCode, zipCode, city);
    assert.equal(result.scope, 'municipality', city);
  }
});

test('Antipolo requires known postal locality and never guesses from house or street digits', () => {
  const api = runtime();
  assert.equal(api.resolvePhilippinePostalCode({ province: 'Rizal', city: 'City of Antipolo', barangay: 'Mayamot' }).zipCode, '1871');
  assert.equal(api.resolvePhilippinePostalCode({ province: 'Rizal', city: 'Antipolo City', barangay: 'Bagong Nayon' }).zipCode, '1872');
  assert.equal(api.resolvePhilippinePostalCode({ province: 'Rizal', city: 'Antipolo', village: 'Cogeo' }).zipCode, '1872');
  for (const details of [{}, { houseNumber: '1871', street: 'Mayamot Street' }, { barangay: 'Mambugan' }, { barangay: 'Mayamot', village: 'Cogeo' }]) {
    const result = api.resolvePhilippinePostalCode({ province: 'Rizal', city: 'Antipolo', ...details });
    assert.equal(result.zipCode, '');
    assert.equal(result.scope, 'ambiguous');
  }
});

test('postal matching keeps same-name towns in their province and leaves unknown combinations manual', () => {
  const api = runtime();
  assert.equal(api.resolvePhilippinePostalCode({ province: 'Laguna', city: 'Rizal' }).zipCode, '4003');
  assert.equal(api.resolvePhilippinePostalCode({ province: 'Nueva Ecija', city: 'Rizal' }).zipCode, '3127');
  assert.equal(api.resolvePhilippinePostalCode({ province: 'Cagayan', city: 'Rizal' }).zipCode, '3526');
  assert.equal(api.resolvePhilippinePostalCode({ province: 'Laguna', city: 'Rodriguez' }).zipCode, '');
  assert.equal(api.resolvePhilippinePostalCode({ province: '', city: 'Taytay' }).zipCode, '');
  assert.equal(api.resolvePhilippinePostalCode({ province: 'Unknown', city: 'Anything', village: '1870' }).scope, 'unknown');
  assert.equal(api.normalizeLocationName('City of Antipolo (Capital)'), api.normalizeLocationName('Antipolo City'));
  assert.equal(api.normalizeLocationName(' Antipolo City (Capital) '), api.normalizeLocationName('Antipolo'));
});
