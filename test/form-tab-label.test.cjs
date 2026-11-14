const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const source = fs.readFileSync(path.join(__dirname, "../src/App.tsx"), "utf8");
const ast = ts.createSourceFile("App.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

test("the mobile Form tab keeps its records route, icon, and accessible label", () => {
  const declarations = ast.statements.flatMap(statement => ts.isVariableStatement(statement)
    ? Array.from(statement.declarationList.declarations) : []);
  const initializer = name => declarations.find(node => node.name.getText(ast) === name).initializer;
  const property = (name, key) => initializer(name).properties.find(node => node.name.getText(ast) === key).initializer.text;
  assert.equal(property("navLabels", "records"), "Form");
  assert.equal(property("navIcons", "records"), "file-text");
  assert.equal(property("screenTitles", "records"), "Medical Form");
  assert.match(initializer("patientNavItems").getText(ast), /\["dashboard", "clinicalHistory", "records", "profile"\]/);
  assert.match(source, /accessibilityLabel=\{profileAddressNeedsAttention \?[^\n]+navLabels\[item\]/);
  assert.match(source, /onPress=\{\(\) => openScreen\(item\)\}/);
});
