const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const source = fs.readFileSync(require('node:path').join(__dirname, '../src/components/ChatTypingIndicator.tsx'), 'utf8');
const appSource = fs.readFileSync(require('node:path').join(__dirname, '../src/App.tsx'), 'utf8');
const nodes = node => !node || typeof node !== 'object' ? [] : [node, ...React.Children.toArray(node.props?.children).flatMap(nodes)];

function harness({ state = 'active' } = {}) {
  let effect, cleanup, mounted = false, refs, resolvePreference;
  const preference = new Promise(resolve => { resolvePreference = resolve; });
  const listeners = new Map(), loops = [], timings = [];
  class Value {
    constructor(value) { this.value = value; }
    setValue(value) { this.value = value; }
    interpolate(options) { return options; }
  }
  const native = {
    Image: 'Image', View: 'View', Text: 'Text', StyleSheet: { create: styles => styles },
    Easing: { quad: 'quad', inOut: value => value },
    AccessibilityInfo: {
      isReduceMotionEnabled: () => preference,
      addEventListener(name, callback) { listeners.set(name, callback); return { remove: () => listeners.delete(name) }; },
    },
    AppState: { currentState: state, addEventListener(name, callback) { listeners.set(name, callback); return { remove: () => listeners.delete(name) }; } },
    Animated: {
      Value, View: 'AnimatedView', delay: duration => ({ kind: 'delay', duration }),
      timing(value, config) { const timing = { kind: 'timing', value, config }; timings.push(timing); return timing; },
      sequence: children => ({ kind: 'sequence', children }), parallel: children => ({ kind: 'parallel', children }),
      loop(child) { const loop = { child, starts: 0, stops: 0, start() { this.starts++; }, stop() { this.stops++; } }; loops.push(loop); return loop; },
    },
  };
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(source, {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, {
    exports: module.exports, module,
    require: name => name === 'react-native' ? native : name === 'react' ? {
      ...React, useRef(value) { refs ||= { current: value }; return refs; }, useEffect(callback) { if (!mounted) effect = callback; },
    } : name === '../theme/typography' ? { typography: { bodySmall: {} } } : require(name),
  });
  return {
    loops, timings, listeners,
    render(language = 'english', props = {}) {
      const tree = module.exports.default({ language, logoSource: 'public-logo', ...props });
      if (!mounted) { mounted = true; cleanup = effect(); }
      return { tree, nodes: nodes(tree) };
    },
    async preference(value) { resolvePreference(value); await Promise.resolve(); await Promise.resolve(); },
    event(name, value) { listeners.get(name)?.(value); },
    unmount() { cleanup(); },
  };
}

test('typing is a bot-avatar bubble with three teal animated dots and one localized progress announcement', () => {
  const f = harness();
  for (const [language, label] of [['english', 'Alphastar is typing…'], ['tagalog', 'Sumasagot ang Alphastar…']]) {
    const { tree, nodes: rendered } = f.render(language);
    assert.equal(tree.props.accessibilityRole, 'progressbar');
    assert.equal(tree.props.accessibilityLiveRegion, 'polite');
    assert.equal(tree.props.accessibilityLabel, label);
    const image = rendered.find(node => node.type === 'Image');
    assert.equal(image.props.source, 'public-logo');
    assert.equal(image.props.resizeMode, 'contain');
    assert.equal(image.props.accessible, false);
    assert.equal(image.props.style.width, 40); assert.equal(image.props.style.height, 40);
    assert.equal(image.props.style.backgroundColor, undefined, 'No avatar background');
    const dots = rendered.filter(node => node.type === 'AnimatedView');
    assert.equal(dots.length, 3);
    assert.ok(dots.every(dot => dot.props.style[0].backgroundColor === '#0d847b' && dot.props.style[0].width === 6));
    assert.ok(rendered.some(node => node.type === 'Text' && node.props.children === label && node.props.accessible === false));
  }
  f.unmount();
});

test('staggered native animation pauses on minimize, restarts once on foreground, and cleans up on reply/close', async () => {
  const f = harness(); f.render();
  assert.equal(f.loops.length, 0, 'Preference unknown: keep still');
  await f.preference(false);
  assert.equal(f.loops.length, 1); assert.equal(f.loops[0].starts, 1);
  assert.equal(f.loops[0].child.children.length, 3);
  assert.deepEqual(Array.from(f.loops[0].child.children, child => child.children[0].duration), [0, 120, 240]);
  assert.ok(f.timings.every(timing => timing.config.useNativeDriver === true && timing.config.isInteraction === false));
  f.render('tagalog'); assert.equal(f.loops.length, 1, 'Language switches do not create another animation');
  f.event('change', 'background'); assert.equal(f.loops[0].stops, 1);
  f.event('change', 'active'); assert.equal(f.loops.length, 2); assert.equal(f.loops[1].starts, 1);
  f.unmount(); assert.equal(f.loops[1].stops, 1); assert.equal(f.listeners.size, 0);
});

test('reduced-motion changes keep the icon and dots readable without moving or leaking animations', async () => {
  const f = harness(); f.render(); await f.preference(true);
  assert.equal(f.loops.length, 0);
  f.event('reduceMotionChanged', false); assert.equal(f.loops.length, 1);
  f.event('reduceMotionChanged', true); assert.equal(f.loops[0].stops, 1);
  f.unmount(); assert.equal(f.listeners.size, 0);
});

test('a delayed preference cannot start animation after close or override a newer preference', async () => {
  const closed = harness(); closed.render(); closed.unmount(); await closed.preference(false);
  assert.equal(closed.loops.length, 0);
  const changed = harness(); changed.render(); changed.event('reduceMotionChanged', true); await changed.preference(false);
  assert.equal(changed.loops.length, 0); changed.unmount();
  const background = harness({ state: 'background' }); background.render(); await background.preference(false);
  assert.equal(background.loops.length, 0); background.event('change', 'active');
  assert.equal(background.loops.length, 1); background.unmount();
});

test('the actual chat uses the new indicator only while a reply is pending', () => {
  assert.match(appSource, /\{isTyping && <TypingIndicator language=\{assistantLanguage\} \/>\}/);
  assert.match(appSource, /return <ChatTypingIndicator language=\{language\} logoSource=\{profileLogoImage\} \/>/);
  assert.doesNotMatch(source, /fetch\(|setInterval\(/);
});

test('human-chat initials and clinic logos share a fixed circular avatar without a full-row background', () => {
  for (const avatarInitials of ['S', 'FS', undefined]) {
    const f = harness();
    const { tree, nodes: rendered } = f.render('english', { circleAvatar: true, avatarSize: 30, avatarInitials, label: 'Support is typing…' });
    const frame = rendered.find(node => Array.isArray(node.props.style) && node.props.style[0]?.borderWidth === 1);
    assert.ok(frame); const style = Object.assign({}, ...frame.props.style);
    assert.equal(style.width, 30); assert.equal(style.height, 30); assert.equal(style.borderRadius, 15);
    assert.equal(style.flexShrink, 0); assert.equal(style.overflow, 'hidden'); assert.equal(frame.props.accessible, false);
    assert.equal(tree.props.style.backgroundColor, undefined); assert.equal(tree.props.style.position, undefined);
    if (avatarInitials) assert.ok(rendered.some(node => node.type === 'Text' && node.props.children === avatarInitials));
    else assert.equal(rendered.find(node => node.type === 'Image').props.style.width, '100%');
    f.unmount();
  }
});
