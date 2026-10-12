const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

const source = fs.readFileSync(path.join(__dirname, '../src/App.tsx'), 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

function find(predicate, node = ast) {
  if (predicate(node)) return node;
  return ts.forEachChild(node, child => find(predicate, child));
}

function declaration(name) {
  const node = find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.ok(node, `Missing declaration: ${name}`);
  return node;
}

function evaluate(code, context = {}) {
  const compiled = ts.transpileModule(code, {
    compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return vm.runInNewContext(compiled, context);
}

test('Home shows only the first name, without changing the saved full name', () => {
  const firstName = evaluate(`${declaration('getDashboardFirstName').getText(ast)}; getDashboardFirstName;`);
  for (const [fullName, expected] of [
    ['Fredilito Sambal', 'Fredilito'], ['Maria Ana Dela Cruz', 'Maria'], ['  Juan   Santos  ', 'Juan'],
    ['Juan\nSantos', 'Juan'], ['María-José Santos', 'María-José'], ["O'Neil Cruz", "O'Neil"],
    ['Cher', 'Cher'], ['', 'Patient'], ['  \t ', 'Patient'],
  ]) {
    const profile = Object.freeze({ fullName });
    assert.equal(firstName(profile.fullName), expected);
    assert.equal(profile.fullName, fullName);
  }
});

test('Home keeps morning, afternoon and evening greetings above the name', () => {
  const greeting = evaluate(`${declaration('getDashboardGreeting').getText(ast)}; getDashboardGreeting;`);
  for (const [hour, expected] of [[0, 'Magandang umaga,'], [11, 'Magandang umaga,'],
    [12, 'Magandang hapon,'], [17, 'Magandang hapon,'], [18, 'Magandang gabi,'], [23, 'Magandang gabi,']]) {
    assert.equal(greeting({ getHours: () => hour }), expected);
  }
});

test('the actual Home name stays on one fitted line and never renders the surname', () => {
  const dashboard = declaration('Dashboard');
  const binding = find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === 'greetingName', dashboard);
  assert.ok(binding);
  const nameText = find(node => ts.isJsxElement(node) && node.openingElement.tagName.getText(ast) === 'Text' &&
    node.openingElement.attributes.getText(ast).includes('styles.greetingName'), dashboard);
  assert.ok(nameText);
  const element = evaluate(`${declaration('getDashboardFirstName').getText(ast)};
    const ${binding.getText(ast)};
    (${nameText.getText(ast)});`, {
    React, Text: 'Text', styles: { greetingName: {} }, patientName: 'Fredilito Sambal',
  });
  assert.equal(element.props.children, 'Fredilito');
  assert.equal(element.props.numberOfLines, 1);
  assert.equal(element.props.ellipsizeMode, 'tail');
  assert.equal(element.props.adjustsFontSizeToFit, true);
  assert.equal(element.props.minimumFontScale, 0.8);
});
