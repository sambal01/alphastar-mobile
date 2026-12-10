'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const source = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function find(predicate, node = ast) {
  if (predicate(node)) return node;
  return ts.forEachChild(node, child => find(predicate, child));
}
function evaluate(code, context) {
  return vm.runInNewContext(ts.transpileModule(code, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022,
  } }).outputText, { require, exports: {}, ...context });
}
const theme = {};
evaluate(fs.readFileSync(path.join(root, 'src/theme/typography.ts'), 'utf8'), { exports: theme });
const styleDeclaration = find(node => ts.isVariableDeclaration(node) && node.name.getText(ast) === 'styles');
const selected = styleDeclaration.initializer.arguments[0].properties.filter(node =>
  /^(record(Floating|InputSurface|PersonalGridItem|FieldInput|CompactInput|DateField|ChoiceField$|FlowActions|LandingNext))/.test(node.name?.getText(ast)));
const styles = evaluate(`({${selected.map(node => node.getText(ast)).join(',')}})`, { typography: theme.typography });
const flatten = style => Array.isArray(style) ? Object.assign({}, ...style.filter(Boolean).map(flatten)) : style;
function controls(native, react = React) {
  const floating = find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'FloatingPatientInput');
  const FloatingPatientInput = evaluate(`${floating.getText(ast)}; FloatingPatientInput`, {
    useState: react.useState, useRef: react.useRef, useEffect: react.useEffect,
    Animated: native.Animated, Easing: { out: fn => fn, cubic: value => value ** 3 },
    View: native.View, Text: native.Text, TextInput: native.TextInput, styles,
  });
  function component(filename) {
  const module = { exports: {} };
  evaluate(fs.readFileSync(path.join(root, 'src/components', filename), 'utf8'), {
    module, exports: module.exports, require(name) {
      if (name === 'react') return react;
      if (name === 'react-native') return native;
      if (name === './ConnectedSelect') return { __esModule: true, default: component('ConnectedSelect.tsx') };
      if (name === './AppIcon') return { __esModule: true, default: props => React.createElement(native.Text, props, '⌄') };
      if (name === 'react/jsx-runtime') return require(name);
      throw Error('Unexpected control dependency: ' + name);
    },
  });
  return module.exports.default;
  }
  return { FloatingPatientInput, ExaminationKindSelector: component('ExaminationKindSelector.tsx'), ConnectedSelect: component('ConnectedSelect.tsx') };
}
function animatedMock() {
  const animations = [];
  class Value {
    constructor(value) { this.value = value; }
    setValue(value) { this.value = value; }
    interpolate({ inputRange, outputRange, extrapolate }) { return { read: () => {
      let ratio = (this.value - inputRange[0]) / (inputRange[1] - inputRange[0]);
      if (extrapolate === 'clamp') ratio = Math.max(0, Math.min(1, ratio));
      return outputRange[0] + ratio * (outputRange[1] - outputRange[0]);
    } }; }
  }
  const Animated = { Value, Text: 'AnimatedText', View: 'AnimatedView', ScrollView: 'ScrollView',
    event(mapping, config) { return Object.assign(event => mapping[0].nativeEvent.contentOffset.y.setValue(event.nativeEvent.contentOffset.y), { useNativeDriver: config.useNativeDriver }); },
    timing(value, config) {
    const animation = { config, stopped: false, start(callback) { value.value = config.toValue; callback?.({ finished: true }); }, stop() { this.stopped = true; } };
    animations.push(animation); return animation;
  } };
  return { animations, native: { Animated, View: 'View', Text: 'Text', TextInput: 'TextInput', Pressable: 'Pressable', ScrollView: 'ScrollView',
    Modal: props => props.visible ? React.createElement('Modal', props, props.children) : null,
    useWindowDimensions: () => ({ width: 360, height: 800 }), Keyboard: { dismiss() {}, addListener: () => ({ remove() {} }) },
    StyleSheet: { create: value => value, absoluteFill: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 } } } };
}
module.exports = { controls, styles, flatten, animatedMock };
