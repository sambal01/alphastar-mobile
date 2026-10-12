const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

const appSource = fs.readFileSync(path.join(__dirname, '../src/App.tsx'), 'utf8');
const appAst = ts.createSourceFile('App.tsx', appSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const iconSource = fs.readFileSync(path.join(__dirname, '../src/components/ChatLauncherIcon.tsx'), 'utf8');
function find(predicate, node = appAst) {
  if (predicate(node)) return node;
  return ts.forEachChild(node, child => find(predicate, child));
}
function evaluate(source, context = {}) {
  const output = ts.transpileModule(source, {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return vm.runInNewContext(output, { exports: {}, ...context, require });
}
function declaration(name) {
  const node = find(node => ts.isVariableDeclaration(node) && node.name.getText(appAst) === name);
  assert.ok(node, `Missing ${name}`);
  return `const ${node.getText(appAst)};`;
}
const plain = value => JSON.parse(JSON.stringify(value));
function fixture(width = 360, bottomNavHeight = 80) {
  const constants = evaluate(
    [declaration('tawkNavSize'), declaration('tawkNavSideInset'), declaration('tawkPromptWidth')].join('\n') +
    '\n({ tawkNavSize, tawkNavSideInset, tawkPromptWidth });',
    { SCREEN: { width }, Math },
  );
  const stylesNode = find(node => ts.isVariableDeclaration(node) && node.name.getText(appAst) === 'styles');
  const names = new Set(['tawkNavButton', 'tawkNavPressed', 'tawkNavDock']);
  const properties = stylesNode.initializer.arguments[0].properties.filter(node => names.has(node.name?.getText(appAst)));
  const styles = evaluate(`({${properties.map(node => node.getText(appAst)).join(',')}})`, constants);
  const dock = find(node => ts.isJsxElement(node) && node.openingElement.tagName.getText(appAst) === 'View' &&
    node.openingElement.attributes.properties.some(attribute => attribute.name?.text === 'style' && attribute.initializer?.getText(appAst).includes('styles.tawkNavDock')));
  assert.ok(dock);
  const dockStyle = dock.openingElement.attributes.properties.find(attribute => attribute.name?.text === 'style').initializer.expression;
  const placement = evaluate(dockStyle.getText(appAst), { ...constants, bottomNavHeight, styles });
  const button = find(node => ts.isJsxElement(node) && node.openingElement.tagName.getText(appAst) === 'Pressable' &&
    node.openingElement.attributes.properties.some(attribute => attribute.name?.text === 'accessibilityLabel' && attribute.initializer?.text === 'Open Alphastar Assistant'));
  assert.ok(button);
  let opens = 0;
  const element = evaluate(button.getText(appAst), {
    React, Pressable: 'Pressable', ChatLauncherIcon: 'ChatLauncherIcon', styles,
    openTawkAssistant: () => { opens++; },
  });
  return { constants: plain(constants), styles: plain(styles), placement: plain(Object.assign({}, ...placement)), element, opens: () => opens };
}

test('launcher uses the website-sized teal circle and a soft unclipped shadow', () => {
  const { styles } = fixture();
  assert.equal(styles.tawkNavButton.backgroundColor, '#0d847b');
  assert.equal(styles.tawkNavButton.width, 54);
  assert.equal(styles.tawkNavButton.height, 54);
  assert.equal(styles.tawkNavButton.borderRadius, 27);
  assert.equal(styles.tawkNavButton.alignItems, 'center');
  assert.equal(styles.tawkNavButton.justifyContent, 'center');
  assert.equal(styles.tawkNavButton.overflow, undefined, 'Do not clip the shadow');
  assert.equal(styles.tawkNavButton.shadowColor, '#0d847b');
  assert.equal(styles.tawkNavButton.shadowOpacity, 0.22);
  assert.equal(styles.tawkNavButton.shadowRadius, 14);
  assert.equal(styles.tawkNavButton.elevation, 6);
});

test('native vector matches the white rounded speech-bubble outline in the reference', () => {
  const module = { exports: {} };
  const output = ts.transpileModule(iconSource, {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(output, {
    module, exports: module.exports,
    require: name => name === 'react-native-svg' ? { __esModule: true, default: 'Svg', Path: 'Path' } : require(name),
  });
  const icon = module.exports.default();
  assert.equal(icon.type, 'Svg');
  assert.equal(icon.props.width, 28);
  assert.equal(icon.props.height, 28);
  assert.equal(icon.props.viewBox, '0 0 24 24');
  assert.equal(icon.props.fill, 'none');
  assert.equal(icon.props.accessible, false, 'The labeled button owns accessibility');
  assert.equal(icon.props.pointerEvents, 'none', 'The vector does not intercept taps');
  const shape = React.Children.only(icon.props.children);
  assert.equal(shape.type, 'Path');
  assert.equal(shape.props.d, 'M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v8z');
  assert.equal(shape.props.stroke, '#ffffff');
  assert.equal(shape.props.strokeWidth, 2);
  assert.equal(shape.props.strokeLinecap, 'round');
  assert.equal(shape.props.strokeLinejoin, 'round');
  assert.equal((54 - icon.props.width) / 2, 13, 'Balanced inner spacing');
});

test('button opens the existing assistant and no longer renders the previous logo image', () => {
  const f = fixture();
  assert.equal(f.element.type, 'Pressable');
  assert.equal(f.element.props.accessibilityLabel, 'Open Alphastar Assistant');
  assert.equal(f.element.props.accessibilityRole, 'button');
  assert.equal(f.element.props.hitSlop, 6);
  assert.equal(React.Children.only(f.element.props.children).type, 'ChatLauncherIcon');
  f.element.props.onPress();
  assert.equal(f.opens(), 1);
  assert.ok(!appSource.includes('tawkLogoImage'));
  assert.ok(!appSource.includes('styles.tawkNavImage'));
});

test('button and optional prompt fit phones/tablets and remain above safe-area-aware navigation', () => {
  for (const width of [280, 320, 360, 390, 414, 480, 768, 1024]) {
    for (const bottomNavHeight of [66, 80, 104]) {
      const f = fixture(width, bottomNavHeight);
      assert.equal(f.placement.position, 'absolute');
      assert.equal(f.placement.right, 16);
      assert.equal(f.placement.bottom - bottomNavHeight, 12);
      assert.ok(width - f.placement.right - f.styles.tawkNavButton.width >= 16);
      const dockWidth = f.styles.tawkNavButton.width + f.styles.tawkNavDock.gap + f.constants.tawkPromptWidth;
      assert.ok(width - f.placement.right - dockWidth >= 16, `${width}: help prompt stays within the viewport`);
      assert.ok(f.styles.tawkNavDock.zIndex > 0);
    }
  }
});

test('press feedback is subtle and the original launcher visibility and chat animations remain intact', () => {
  const f = fixture();
  const normal = plain(Object.assign({}, ...f.element.props.style({ pressed: false }).filter(Boolean)));
  const pressed = plain(Object.assign({}, ...f.element.props.style({ pressed: true }).filter(Boolean)));
  assert.equal(normal.opacity, undefined);
  assert.equal(pressed.opacity, 0.94);
  assert.deepEqual(pressed.transform, [{ scale: 0.97 }]);
  assert.equal(pressed.backgroundColor, normal.backgroundColor);
  assert.match(appSource, /screen === "dashboard" && !tawkBubbleOpen && !humanSupportBubbleOpen/);
  assert.match(appSource, /onPress=\{openTawkAssistant\}/);
  assert.match(appSource, /opacity: tawkBubbleProgress/);
  assert.match(appSource, /\{ translateY: tawkBubbleTranslateY \}/);
  assert.match(appSource, /onRequestClose=\{humanSupportBubbleOpen \? closeHumanSupport : closeTawkAssistant\}/);
});
