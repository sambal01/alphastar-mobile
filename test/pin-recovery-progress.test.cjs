const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/components/PinRecoveryProgress.tsx'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText;
const mod = { exports: {} };
vm.runInNewContext(code, {
  module: mod, exports: mod.exports,
  require(name) {
    if (name.startsWith('react/') || name === 'react') return require(name);
    if (name === 'react-native') return { View: 'View', Text: 'Text', StyleSheet: { create: styles => styles } };
    throw new Error(name);
  },
});
const Progress = mod.exports.default;
const labels = ['Enter OTP', 'Create New PIN', 'Confirm New PIN'];
const flatten = value => Array.isArray(value) ? Object.assign({}, ...value.filter(Boolean)) : value;

async function fixture(activeStep) {
  let tree;
  await act(() => { tree = create(React.createElement(Progress, { activeStep })); });
  const container = tree.root.findAllByType('View')[0];
  return { tree, container, columns: container.children, close: () => act(() => tree.unmount()) };
}

test('all recovery stages keep equally centered numbers and labels on small phones and wider layouts', async () => {
  for (const activeStep of [1, 2, 3]) {
    const f = await fixture(activeStep);
    try {
      assert.equal(f.container.props.accessibilityLabel, `Step ${activeStep} of 3: ${labels[activeStep - 1]}`);
      assert.equal(f.columns.length, 3);
      assert.equal(f.container.props.style.width, '100%');
      assert.equal(f.container.props.style.flexDirection, 'row');
      for (const width of [240, 272, 312, 342, 390, 720]) {
        const available = Math.min(width, f.container.props.style.maxWidth);
        const cellWidth = available / 3;
        const centers = f.columns.map((column, index) => {
          const columnStyle = flatten(column.props.style);
          assert.equal(columnStyle.flex, 1);
          assert.equal(columnStyle.minWidth, 0);
          assert.equal(columnStyle.alignItems, 'center');
          const [row, label] = column.children;
          assert.equal(row.props.style.width, '100%');
          assert.equal(row.children.length, 3, 'Every row has two equal half-lines, including hidden edge spacers');
          const [left, circle, right] = row.children;
          const leftStyle = flatten(left.props.style);
          const rightStyle = flatten(right.props.style);
          const circleStyle = flatten(circle.props.style);
          assert.equal(leftStyle.flex, 1); assert.equal(rightStyle.flex, 1);
          assert.equal(leftStyle.height, rightStyle.height);
          assert.equal(circleStyle.width, 40); assert.equal(circleStyle.height, 40);
          assert.equal(circleStyle.flexShrink, 0);
          const halfLineWidth = (cellWidth - circleStyle.width) / 2;
          assert.ok(halfLineWidth > 0);
          const center = index * cellWidth + halfLineWidth + circleStyle.width / 2;
          assert.ok(Math.abs(center - (index + 0.5) * cellWidth) < 0.000001);
          const labelStyle = flatten(label.props.style);
          assert.equal(label.props.children, labels[index]);
          assert.equal(labelStyle.width, '100%');
          assert.equal(labelStyle.textAlign, 'center');
          assert.equal(labelStyle.textAlignVertical, 'top');
          assert.equal(labelStyle.includeFontPadding, false);
          assert.equal(labelStyle.marginTop, 8);
          assert.equal(labelStyle.paddingHorizontal, 4);
          assert.equal(labelStyle.minHeight, labelStyle.lineHeight * 2, 'All labels reserve two aligned rows');
          assert.equal(labelStyle.height, undefined, 'Larger accessibility text can grow without clipping');
          assert.equal(label.props.numberOfLines, undefined, 'Long labels can wrap instead of truncating');
          return center;
        });
        assert.ok(Math.abs((centers[1] - centers[0]) - (centers[2] - centers[1])) < 0.000001);
      }
    } finally { await f.close(); }
  }
});

test('connectors are continuous and only completed steps show checks at each stage', async () => {
  for (const activeStep of [1, 2, 3]) {
    const f = await fixture(activeStep);
    try {
      const rows = f.columns.map(column => column.children[0]);
      const firstLeft = flatten(rows[0].children[0].props.style);
      const lastRight = flatten(rows[2].children[2].props.style);
      assert.equal(firstLeft.opacity, 0); assert.equal(lastRight.opacity, 0);
      for (let index = 0; index < 2; index++) {
        const right = flatten(rows[index].children[2].props.style);
        const left = flatten(rows[index + 1].children[0].props.style);
        assert.equal(right.opacity, undefined); assert.equal(left.opacity, undefined);
        assert.equal(right.backgroundColor, left.backgroundColor, 'Both halves of a connector have one color');
        assert.equal(right.backgroundColor, index + 1 < activeStep ? '#15b4a8' : '#dbe6e9');
      }
      for (let index = 0; index < 3; index++) {
        const circle = rows[index].children[1];
        assert.equal(circle.children[0].props.children, index + 1 < activeStep ? '✓' : index + 1);
        assert.equal(flatten(circle.props.style).borderColor, index + 1 <= activeStep ? '#0f8f82' : '#dbe6e9');
      }
    } finally { await f.close(); }
  }
});
