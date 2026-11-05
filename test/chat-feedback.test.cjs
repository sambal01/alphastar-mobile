const test = require('node:test');
const assert = require('node:assert/strict');
const feedback = require('./helpers/chat-feedback.cjs');
const presentation = require('./helpers/chat-presentation.cjs');
const plain = value => JSON.parse(JSON.stringify(value));

test('simpler built-in guides cover supported patient tasks in English and simple Tagalog', () => {
  for (const topic of ['booking-guide', 'home-service', 'book', 'requirements', 'records-guide', 'account-help', 'profile-help', 'appointment-status', 'reschedule', 'cancel', 'privacy']) {
    const copy = feedback.assistantSimplerExplanation(topic);
    assert.ok(copy?.english && copy?.tagalog, `${topic}: two language copies`);
    assert.ok(copy.english.length < 650 && copy.tagalog.length < 650, `${topic}: concise guidance`);
    assert.ok(!/appointment (?:is|has been) confirmed|request has been submitted|cancelled successfully/i.test(copy.english));
    assert.equal(presentation.assistantCopyText(copy, 'english'), copy.english);
    assert.equal(presentation.assistantCopyText(copy, 'tagalog'), copy.tagalog);
  }
  assert.match(feedback.assistantSimplerExplanation('booking-guide').english, /Wait for clinic confirmation/);
  assert.match(feedback.assistantSimplerExplanation('account-help').english, /Never send your password, PIN, or verification code/);
  assert.match(feedback.assistantSimplerExplanation('records-guide').english, /not a diagnosis or medical clearance/);
});

test('recovery binds to the rated message, not a newer topic, and offers only safe read-only choices', () => {
  const message = { id: 'old-message', feedbackTopic: 'records-guide', actions: [{ id: 'book' }] };
  assert.deepEqual(plain(feedback.assistantRecoveryActions(message)), [
    { id: 'feedback-explain:old-message', kind: 'quick', label: 'Explain More Simply' },
    { id: 'staff', kind: 'staff', label: 'Talk to Staff Support' },
    { id: 'main-menu', kind: 'quick', label: 'Choose Another Topic' },
  ]);
  for (const topic of ['unknown', 'prices', 'preparation', 'privacy-refusal', 'greeting']) {
    assert.equal(feedback.assistantSimplerExplanation(topic), undefined);
    assert.deepEqual(plain(feedback.assistantRecoveryActions({ id: 'message', feedbackTopic: topic })).map(a => a.id), ['staff', 'main-menu']);
  }
});

test('older messages only infer unambiguous guide actions, never submitted/confirmation actions or patient values', () => {
  assert.equal(feedback.assistantFeedbackTopic([{ id: 'open-records' }]), 'records-guide');
  assert.equal(feedback.assistantFeedbackTopic([{ id: 'open-privacy-policy' }]), 'privacy');
  for (const id of ['book', 'confirm-booking', 'edit-booking', 'connect-human', 'time:08:00', 'private-patient-value']) {
    assert.equal(feedback.assistantFeedbackTopic([{ id }]), undefined);
  }
  assert.equal(feedback.assistantFeedbackTopic(), undefined);
});

test('feedback language explains only the choices actually present and makes no external-submission claim', () => {
  assert.match(presentation.assistantFeedbackCopy('unhelpful', true).english, /Explain More Simply/);
  assert.doesNotMatch(presentation.assistantFeedbackCopy('unhelpful', false).english, /explain|steps/i);
  assert.equal(presentation.assistantActionLabel('Explain More Simply', 'tagalog'), 'Ipaliwanag nang Mas Simple');
  assert.equal(presentation.assistantActionLabel('Choose Another Topic', 'tagalog'), 'Pumili ng Ibang Paksa');
  for (const canExplain of [true, false]) for (const vote of ['helpful', 'unhelpful']) {
    assert.doesNotMatch(JSON.stringify(presentation.assistantFeedbackCopy(vote, canExplain)), /sent to (?:clinic|staff)|recorded (?:by|in) (?:clinic|server)|staff (?:has been|have been) notified/i);
  }
});
