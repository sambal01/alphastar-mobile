const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript');
const app = fs.readFileSync('src/App.tsx', 'utf8'), ast = ts.createSourceFile('App.tsx', app, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const fn = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'getClinicOpenStatus');
const clinic = vm.runInNewContext(ts.transpileModule(fn.getText(ast) + ';getClinicOpenStatus;', { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText);
test('clinic hours respect Manila lunch break, 7 AM opening and 4 PM closing on every day', () => {
  for (const day of ['2027-02-10', '2027-02-14']) {
    for (const [time, open] of [['06:59', false], ['07:00', true], ['11:59', true], ['12:00', false], ['12:59', false], ['13:00', true], ['15:59', true], ['16:00', false]]) {
      assert.equal(clinic(new Date(day + 'T' + time + ':00+08:00')).isOpen, open, day + ' ' + time);
    }
    assert.match(clinic(new Date(day + 'T12:30:00+08:00')).label, /Lunch break/);
  }
});
