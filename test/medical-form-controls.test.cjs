'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { act, create } = require('react-test-renderer');
const { controls, styles, flatten, animatedMock } = require('./helpers/medical-form-controls.cjs');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

test('simplified form guidance uses Medical Form and the Profile Account history location in both languages', () => {
  const copy = require('./helpers/chat-feedback.cjs').assistantSimplerExplanation('records-guide');
  for (const language of ['english', 'tagalog']) {
    assert.match(copy[language], /Medical Form/);
    assert.match(copy[language], /Profile > Account > Medical Form History/);
    assert.doesNotMatch(copy[language], /Medical Info Form|Records > Medical Form History/);
  }
});

test('student selector opens in an anchored portal without moving the original box and closes after either selection', async () => {
  const { native, animations } = animatedMock(), { ExaminationKindSelector } = controls(native);
  const choices = []; let tree;
  function Host() {
    const [value, setValue] = React.useState(null);
    return React.createElement(ExaminationKindSelector, { value, onChange(value) { choices.push(value); setValue(value); } });
  }
  await act(() => { tree = create(React.createElement(Host), { createNodeMock: () => ({ measureInWindow: callback => callback(16, 100, 328, 58) }) }); });
  const trigger = () => tree.root.findByProps({ testID: 'examination-kind-trigger' });
  const menu = () => tree.root.findByProps({ testID: 'examination-kind-menu' });
  const box = () => tree.root.findByProps({ testID: 'examination-kind-box' });
  assert.equal(trigger().parent, box());
  assert.equal(tree.root.findAllByType('Modal').length, 0);
  assert.equal(flatten(box().props.style).overflow, 'hidden');
  assert.equal(tree.root.findAllByType('Modal').length, 0);
  for (const [label, value] of [['Student', 'smape'], ['Non-student', 'mape'], ['Student', 'smape']]) {
    await act(() => trigger().props.onPress());
    assert.equal(trigger().props.accessibilityState.expanded, true);
    const popup=tree.root.findByProps({testID:'examination-kind-popup'});
    assert.equal(flatten(popup.props.style).position,'absolute');
    assert.equal(flatten(popup.props.style).top,100);
    assert.equal(flatten(popup.props.style).left,16);
    assert.equal(flatten(popup.props.style).width,328);
    assert.equal(trigger().parent,box(),'The original trigger stays in its original box');
    await act(() => tree.root.findByProps({ accessibilityLabel: label }).props.onPress());
    assert.equal(trigger().props.accessibilityState.expanded, false);
    assert.equal(tree.root.findAllByType('Modal').length,0);
    assert.ok(trigger().findAllByType('Text').some(node => node.props.children === label));
    assert.equal(choices.at(-1), value);
  }
  await act(() => trigger().props.onPress()); await act(() => tree.root.findByProps({testID:'examination-kind-active-trigger'}).props.onPress());
  assert.equal(trigger().props.accessibilityState.expanded, false);
  assert.ok(animations.every(animation => [140,170].includes(animation.config.duration) && animation.config.useNativeDriver === true));
  await act(() => tree.unmount()); assert.ok(animations.every(animation => animation.stopped));
});

test('floating labels stay inside the input and preserve typing, focus, submit and error behavior', async () => {
  const { native, animations } = animatedMock(), { FloatingPatientInput } = controls(native);
  const events = []; let tree;
  const props = { accessibilityLabel: 'First Name', label: 'First Name', value: '', containerStyle: styles.recordPersonalGridItem,
    onChangeText: value => events.push(['change', value]), onFocusChange: value => events.push(['focused', value]),
    onFocus: () => events.push(['focus']), onBlur: () => events.push(['blur']), onSubmitEditing: () => events.push(['next']), returnKeyType: 'next' };
  await act(() => { tree = create(React.createElement(FloatingPatientInput, props)); });
  const input = () => tree.root.findByType('TextInput');
  const label = () => flatten(tree.root.findByType('AnimatedText').props.style);
  assert.equal(label().top.read(), 26); assert.equal(input().props.underlineColorAndroid, 'transparent');
  await act(() => input().props.onFocus({}));
  assert.equal(label().top.read(), 9); assert.equal(label().fontSize.read(), 11);
  assert.equal(label().left, 14); assert.equal(label().right, 14);
  const inputStyle = flatten(input().props.style);
  assert.ok(label().top.read() + label().lineHeight < inputStyle.paddingTop, 'Raised label clears the entered text');
  assert.ok(label().top.read() > inputStyle.borderWidth, 'Label never crosses the border');
  assert.equal(inputStyle.textAlign, 'left'); assert.equal(inputStyle.width, '100%');
  assert.equal(flatten(input().parent.props.style).position, 'relative');
  await act(() => input().props.onChangeText('Synthetic name'));
  await act(() => tree.update(React.createElement(FloatingPatientInput, { ...props, value: 'Synthetic name', error: 'Synthetic validation message' })));
  await act(() => input().props.onBlur({})); assert.equal(label().top.read(), 9, 'Filled label remains raised after blur');
  const error = tree.root.findAllByType('Text').find(node => node.props.children === 'Synthetic validation message');
  assert.equal(error.parent, input().parent.parent, 'Errors sit below the entire input surface');
  await act(() => input().props.onSubmitEditing());
  assert.deepEqual(events, [['focused', true], ['focus'], ['change', 'Synthetic name'], ['focused', false], ['blur'], ['next']]);
  await act(() => tree.update(React.createElement(FloatingPatientInput, props)));
  assert.equal(label().top.read(), 26, 'Clearing restores the label smoothly');
  assert.ok(animations.every(animation => animation.config.duration === 170));
  await act(() => tree.unmount()); assert.ok(animations.every(animation => animation.stopped));
});

test('a selector near the screen bottom opens above and dismisses without changing the selection', async () => {
  const { native } = animatedMock(), { ConnectedSelect } = controls(native); let tree, changes = 0;
  await act(() => { tree = create(React.createElement(ConnectedSelect, {
    accessibilityLabel: 'Sex', label: 'Sex', placeholder: 'Sex', value: 'Female',
    options: ['Male','Female','Prefer not to say'].map(value=>({value,label:value})), onChange(){changes++;},
  }), { createNodeMock: () => ({ measureInWindow: callback => callback(16, 680, 328, 76) }) }); });
  await act(() => tree.root.findByProps({testID:'connected-select-trigger'}).props.onPress());
  const popup=flatten(tree.root.findByProps({testID:'connected-select-popup'}).props.style);
  assert.equal(popup.bottom,44); assert.equal(popup.top,undefined);
  await act(() => tree.root.findByProps({accessibilityLabel:'Close choices'}).props.onPress());
  assert.equal(tree.root.findAllByType('Modal').length,0); assert.equal(changes,0);
  await act(() => tree.unmount());
});
for (const [label, options] of [
  ['Civil Status', ['Single','Married','Engaged','In a relationship','Separated','Divorced','Widowed','Prefer not to say']],
  ['Relation to You', ['Mother','Father','Grandparent','Sibling','Aunt / Uncle','Legal Guardian','Other']],
]) test(label + ' has a bounded scrollable list with a visible scrollbar and every choice stays selectable', async () => {
  for (const y of [100, 680]) {
    const { native } = animatedMock(), { ConnectedSelect } = controls(native), selected = [];
    let tree, renders = 0;
    await act(() => { tree = create(React.createElement(React.Profiler, { id: 'dropdown', onRender: () => renders++ }, React.createElement(ConnectedSelect, { accessibilityLabel: label, label, placeholder: label, value: null,
      options: options.map(value => ({ value, label: value })), onChange: value => selected.push(value), fieldStyle: { minHeight: 76 },
    })), { createNodeMock: () => ({ measureInWindow: callback => callback(16, y, 328, 76) }) }); });
    const trigger = () => tree.root.findByProps({ testID: 'connected-select-trigger' });
    await act(() => trigger().props.onPress());
    const scroll = tree.root.findByType('ScrollView'), style = flatten(scroll.props.style);
    assert.ok(style.height > 0 && style.height <= 250 && style.height < options.length * 50);
    assert.equal(style.height, style.maxHeight); assert.equal(style.flexGrow, 0);
    assert.equal(scroll.props.nestedScrollEnabled, true); assert.equal(scroll.props.showsVerticalScrollIndicator, true); assert.equal(scroll.props.persistentScrollbar, true);
    const track = () => flatten(tree.root.findByProps({ testID: 'connected-select-scroll-track' }).props.style);
    const thumb = () => flatten(tree.root.findByProps({ testID: 'connected-select-scroll-thumb' }).props.style);
    assert.equal(thumb().transform[0].translateY.read(), 0, 'The thumb is visible at the top before the first swipe');
    assert.equal(tree.root.findByProps({ testID: 'connected-select-scroll-track' }).props.pointerEvents, 'none');
    await act(() => {
      scroll.props.onLayout({ nativeEvent: { layout: { height: 200 } } });
      scroll.props.onContentSizeChange(328, 500);
      scroll.props.onScroll({ nativeEvent: { contentOffset: { y: 150 } } });
    });
    assert.ok(thumb().height > 0 && thumb().height < track().height);
    assert.equal(thumb().transform[0].translateY.read(), (track().height - thumb().height) / 2);
    const beforeScroll = renders;
    assert.equal(scroll.props.onScroll.useNativeDriver, true);
    await act(() => { for (let y = 0; y <= 300; y += 5) scroll.props.onScroll({ nativeEvent: { contentOffset: { y } } }); });
    assert.equal(renders, beforeScroll, '61 scroll frames cause zero React commits');
    await act(() => scroll.props.onScroll({ nativeEvent: { contentOffset: { y: 300 } } }));
    assert.equal(thumb().transform[0].translateY.read() + thumb().height, track().height, 'Thumb reaches the bottom with the last choice');
    assert.equal(scroll.findAllByType('Pressable').length, options.length);
    await act(() => tree.root.findByProps({ accessibilityLabel: options.at(-1) }).props.onPress());
    assert.equal(selected.at(-1), options.at(-1)); assert.equal(trigger().props.accessibilityState.expanded, false);
    await act(() => trigger().props.onPress());
    assert.equal(thumb().transform[0].translateY.read(), 0, 'Reopening resets the visible scroll indicator');
    await act(() => tree.unmount());
  }
});

test('short lists do not show an unnecessary custom scroll track', async () => {
  const { native } = animatedMock(), { ConnectedSelect } = controls(native);
  let tree;
  await act(() => { tree = create(React.createElement(ConnectedSelect, { accessibilityLabel: 'Sex', placeholder: 'Sex', value: null,
    options: [{ value: 'Female', label: 'Female' }, { value: 'Male', label: 'Male' }], onChange() {},
  }), { createNodeMock: () => ({ measureInWindow: callback => callback(16, 100, 328, 76) }) }); });
  await act(() => tree.root.findByProps({ testID: 'connected-select-trigger' }).props.onPress());
  assert.equal(tree.root.findAllByProps({ testID: 'connected-select-scroll-track' }).length, 0);
  await act(() => tree.unmount());
});

test('filled and read-only fields keep consistent white-card geometry without border-masking labels', async () => {
  const { native } = animatedMock(), { FloatingPatientInput } = controls(native);
  for (const editable of [true, false]) {
    let tree; await act(() => { tree = create(React.createElement(FloatingPatientInput, {
      accessibilityLabel: 'Emergency Contact Number', label: 'Emergency Contact Number', value: '09123456789', editable,
      keyboardType: 'phone-pad', containerStyle: styles.recordPersonalGridItem, onChangeText() {},
    })); });
    const input = tree.root.findByType('TextInput'), label = tree.root.findByType('AnimatedText');
    assert.equal(input.props.editable, editable); assert.equal(input.props.keyboardType, 'phone-pad');
    assert.equal(flatten(label.props.style).top.read(), 9); assert.equal(flatten(label.props.style).backgroundColor, undefined);
    assert.equal(styles.recordPersonalGridItem.padding, 0);
    assert.equal(flatten(input.props.style).minHeight, 76); assert.equal(flatten(input.props.style).height, undefined);
    await act(() => tree.unmount());
  }
});
