const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../src/App.tsx'), 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function find(predicate, node = ast) {
  if (predicate(node)) return node;
  return ts.forEachChild(node, child => find(predicate, child));
}
const variables = [
  'tawkHeaderHeight', 'tawkBubbleSideInset', 'tawkBubbleMaxWidth', 'tawkBubbleMaxHeight', 'tawkBubbleWidth',
  'tawkBubbleIdleBottom', 'tawkAvailableHeight', 'tawkBubbleHeight', 'tawkBubbleKeyboardOpen',
  'tawkBubbleKeyboardInset', 'tawkBubbleAvailableAboveKeyboard', 'tawkBubblePanelHeight', 'tawkBubblePanelBottom',
].map(name => {
  const declaration = find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === name);
  assert.ok(declaration, `Missing real app layout variable: ${name}`);
  return `const ${declaration.getText(ast)};`;
});
const popupStyle = find(node => ts.isObjectLiteralExpression(node) && node.properties.some(prop =>
  ts.isPropertyAssignment(prop) && prop.name.getText(ast) === 'bottom' && prop.initializer.getText(ast) === 'tawkBubblePanelBottom'));
assert.ok(popupStyle, 'Evaluate the actual animated popup, not a copied sizing formula');
const widthExpression = popupStyle.properties.find(prop => prop.name?.getText(ast) === 'width').initializer.getText(ast);
const chatHeightAttribute = find(node => ts.isJsxAttribute(node) && node.name.text === 'chatHeight'
  && node.initializer?.expression?.getText(ast).includes('tawkBubblePanelHeight'));
assert.ok(chatHeightAttribute);
const compiled = ts.transpileModule(`${variables.join('\n')}
({ width: ${widthExpression}, height: tawkBubblePanelHeight, bottom: tawkBubblePanelBottom,
   right: tawkBubbleSideInset, initialWidth: tawkBubbleWidth, bodyHeight: ${chatHeightAttribute.initializer.expression.getText(ast)},
   headerHeight: tawkHeaderHeight, keyboardOverlap: tawkBubbleKeyboardInset,
   maxWidth: tawkBubbleMaxWidth, maxHeight: tawkBubbleMaxHeight });`,
{ compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;

function layout({ width = 390, height = 844, initialWidth = width, initialHeight = height,
  top = 24, bottom = 20, navHeight = 80, keyboardHeight = 0, keyboardVisible = keyboardHeight > 0 } = {}) {
  const context = {
    SCREEN: { width: initialWidth, height: initialHeight },
    hsy: value => Math.round(value * initialHeight / 2436),
    tawkModalViewportHeight: height, tawkModalViewportWidth: width,
    viewportHeight: height, viewportWidth: width,
    tawkModalInitialHeightRef: { current: initialHeight },
    insets: { top, bottom }, bottomNavHeight: navHeight,
    keyboardHeight, keyboardVisible,
  };
  return JSON.parse(JSON.stringify(vm.runInNewContext(compiled, context)));
}

test('Chat With Us is wider and taller on regular phones, with unchanged header and a small screen gutter', () => {
  for (const [width, height] of [[360, 800], [390, 844], [414, 896], [768, 1024]]) {
    const popup = layout({ width, height });
    assert.equal(popup.maxWidth, 380);
    assert.equal(popup.maxHeight, 520);
    assert.equal(popup.headerHeight, 44);
    assert.equal(popup.right, 12);
    assert.equal(popup.width, Math.min(380, width - 24));
    assert.ok(popup.width > Math.min(325, width - 32));
    assert.equal(popup.height, 520);
    assert.equal(popup.bodyHeight + popup.headerHeight + 2, popup.height, 'Chat fits inside the panel border');
  }
});

test('enlarged popup fits short phones, notches, tablets and resized windows without hiding behind system UI', () => {
  for (const width of [280, 320, 360, 390, 414, 768, 1024]) {
    for (const height of [240, 480, 568, 640, 800, 1024]) {
      for (const top of [0, 24, 59]) {
        const options = { width, height, top, bottom: 34, navHeight: 94 };
        const popup = layout(options);
        assert.ok(popup.width <= width - 24 && popup.width >= 0);
        assert.ok(popup.height >= 0 && popup.height <= 520);
        assert.ok(height - popup.bottom - popup.height >= top + 12 - 0.01, 'Room above the panel for safe area');
        assert.ok(popup.bodyHeight + popup.headerHeight + 2 <= popup.height, 'Header/body fit inside the border');
      }
    }
  }
  const splitWindow = layout({ initialWidth: 1024, initialHeight: 2436, width: 320, height: 500, top: 59, navHeight: 94 });
  assert.equal(splitWindow.width, 296, 'Use current modal width, not stale initial screen width');
  assert.equal(splitWindow.bottom, 118, 'Keep original navigation clearance');
  assert.equal(500 - splitWindow.bottom - splitWindow.height, 71, 'Tall-screen scaling cannot cover the notch');
});

test('Android keyboard resize and overlay shrink the larger popup without reserving the keyboard twice', () => {
  for (const initialHeight of [640, 800, 896, 1024]) {
    for (const keyboardHeight of [240, 300, 360]) {
      for (const resizedBy of [0, Math.floor(keyboardHeight / 2), keyboardHeight]) {
        const height = initialHeight - resizedBy;
        const popup = layout({ width: 390, height, initialHeight, top: 24, keyboardHeight });
        assert.equal(popup.keyboardOverlap, keyboardHeight - resizedBy);
        assert.ok(popup.bottom >= popup.keyboardOverlap);
        assert.ok(popup.bottom - popup.keyboardOverlap <= 6);
        assert.ok(height - popup.bottom - popup.height >= 24, 'Panel stays below the status bar');
        assert.ok(popup.bodyHeight >= 44, 'Composer has room to remain visible');
        assert.equal(popup.bodyHeight + popup.headerHeight + 2, popup.height);
      }
    }
  }
});

test('dismissed keyboard restores the enlarged frame and shared support/chat behavior is preserved', () => {
  const restored = layout({ keyboardHeight: 300, keyboardVisible: false });
  assert.equal(restored.height, 520);
  assert.equal(restored.keyboardOverlap, 0);
  assert.equal(restored.bottom, 88);
  assert.match(source, /styles\.humanSupportPanel, humanSupportPanelLayout/);
  assert.match(source, /onRequestClose=\{humanSupportBubbleOpen \? closeHumanSupport : closeTawkAssistant\}/);
  assert.match(source, /opacity: tawkBubbleProgress/);
  assert.match(source, /\{ translateY: tawkBubbleTranslateY \}/);
  assert.match(source, /\{ scale: tawkBubbleScale \}/);
});
