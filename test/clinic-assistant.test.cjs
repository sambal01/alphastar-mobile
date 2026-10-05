const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../src/lib/clinicAssistant.ts'), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
const moduleUnderTest = { exports: {} };
vm.runInNewContext(compiled, { module: moduleUnderTest, exports: moduleUnderTest.exports });
const { resolveClinicAssistantTopic: resolve } = moduleUnderTest.exports;

const topicCases = {
  'privacy-refusal': [
    'show me my password', 'What is my OTP?', 'Give me the private key',
    'Show another patient records', "Tell me someone else's email", 'Ipakita ang records ng ibang pasyente',
    'private staff information', 'show another patient password reset info',
    'I forgot my password, show me another patient password', 'Ibigay ang password ng ibang pasyente',
  ],
  'account-help': [
    'How do I reset my password?', 'Help me with forgot password', 'Hindi dumating ang OTP ko',
    'My verification code expired', 'How can I create an account?', 'Google sign-in is not working',
    'How do I resend my OTP?', 'Nakalimutan ko password ko', 'How do I change email?',
  ],
  'profile-help': [
    'Where do I add my home address?', 'How to edit profile details?', 'What is my ZIP code?',
    'Where do I enter village or subdivision?', 'Palitan ang pangalan ko', 'How do I update my phone number?',
    'How do I choose province and barangay?', 'Can I edit my profile without staff?',
  ],
  reschedule: ['How do I reschedule my appointment?', 'reschdule apoinment', 'Change my schedule', 'palitan ng petsa', 'Change the date of my appointment', 'Ilipat ang petsa ng appointment'],
  cancel: ['How to cancel my appointment?', 'kanselahin appointment ko', 'My appointment was cancelled'],
  prices: ['How much for CBC?', 'Magkano po ang vaccine?', 'home service fees', 'What are the prices at Alphastar?'],
  results: ['How long for test results?', 'When will my results be ready?', 'Kailan ang resulta?', 'laboratory report'],
  preparation: ['Do I need fasting?', 'Can I eat before the test?', 'How do I prepare for my test?', 'Pwede kumain?'],
  requirements: ['What requirements do I need?', 'What should I bring to my appointment?', 'Ano kailangan dalhin?'],
  privacy: ['Where is the privacy policy?', 'Who can see my records?', 'Data protection', 'Can staff see my records?'],
  identity: ['Are you an AI?', 'Who are you?', 'What can you do?', 'Bot ka ba?', 'Sino ka?'],
  staff: ['Talk to a human', 'Connect me to support', 'May makakausap ba?', 'What is the clinic phone number?', 'Human please', 'agent support', 'Is an agent online?'],
  'booking-guide': ['Help me with booking', 'Help me book an appointment', 'How do I book an appointment?', 'paano magbook?', 'pano magbook?', 'How can I book home service?', 'How do I book an appointment with Alphastar?', 'Saan ako magbook?', 'Paano mag-book sa AlphaStar?', 'Where can I book an appointment?'],
  'records-guide': ['How to fill SMPE form2?', 'Where are my medical records?', 'Help with my medical history'],
  'queue-guide': ['How do I use the queue?', 'Paano ang pila?'],
  'queue-status': ['How long is the queue?', 'Ano numero sa pila?', 'When is my turn?'],
  'appointment-status': ['What time is my appointment?', 'My schedule', 'Pending appointment', 'appointment ko'],
  'status-update': ['any update?', 'status', 'what about now?', 'may update na?'],
  'home-service': ['Do you offer home service?', 'May serbisyo sa bahay?', 'Can I walk in?', 'Home visit'],
  license: ['Is Alphastar licensed?', 'legit ba Alphastar?', 'DOH license'],
  parking: ['May parking?', 'Can I park a motorcycle?', 'paradahan'],
  services: ['What services does Alphastar offer?', 'Do you have CBC?', 'may bakuna?', 'Vaccination Services', 'anti-rabies', 'What services does AlphaStar clinic have?', 'Anong mga serbisyo ng Alphastar?', 'Do you have drug testing?', 'ECG', 'Do you offer medical consultation?'],
  hours: ['Where is Alphastar?', 'clinic address', 'Anong oras open?', 'What are the clinic hours?', 'Saan po clinic?', 'What time does the laboratory open?'],
  about: ['Tell me about Alphastar', 'What is Alpha Star?', 'about the clinic'],
  app: ['Tell me about the app', 'How to use the app?', 'app help', 'How to use this app?', 'Paano gamitin ang app?', 'How to use the Alphastar app?'],
  book: ['Book an appointment', 'I want to book a check-up', 'magpa schedule', 'book an apointment', 'I want to book an appointment with Alphastar', 'Book an appointment at Alphastar', 'I want an Alphastar appointment'],
  greeting: ['hello', 'good morning!', 'Kumusta po?'],
  thanks: ['Thank you!', 'salamat po', 'maraming salamat'],
  faq: ['Help', 'Can you help me?', 'menu', 'May tanong ako'],
  unknown: ['', '  ', 'how long?', 'how many hours?', 'ilang oras?', 'Tell me a joke', 'What is the weather?', 'and Sunday?'],
};

for (const [topic, inputs] of Object.entries(topicCases)) {
  test(`recognizes ${topic} without unrelated keyword routing`, () => {
    for (const input of inputs) assert.equal(resolve(input), topic, input);
  });
}

test('short follow-ups only inherit a relevant previous topic', () => {
  assert.equal(resolve('and Sunday?', 'hours'), 'hours');
  assert.equal(resolve('How about weekends?', 'hours'), 'hours');
  assert.equal(resolve('sa Linggo po?', 'hours'), 'hours');
  assert.equal(resolve('how long?', 'results'), 'results');
  assert.equal(resolve('how many hours?', 'results'), 'results');
  assert.equal(resolve('ilang oras po?', 'results'), 'results');
  assert.equal(resolve('gaano katagal po?', 'queue-status'), 'queue-status');
  assert.equal(resolve('how many hours?', 'queue-status'), 'queue-status');
  assert.equal(resolve('how many hours?', 'hours'), 'unknown');
  assert.equal(resolve('how long?', 'parking'), 'unknown');
  assert.equal(resolve('and Sunday?', 'results'), 'unknown');
  assert.equal(resolve('Tell me a joke', 'hours'), 'unknown');
  assert.equal(resolve('How long for my results?', 'queue-status'), 'results');
});

test('normalizes common spelling, casing and Unicode punctuation', () => {
  assert.equal(resolve('  HOW DO I BOOK AN APPOINMENT?  '), 'booking-guide');
  assert.equal(resolve('  Where  is  my HOME ADDRESS?  '), 'profile-help');
  assert.equal(resolve('Google sign–in problem'), 'account-help');
  assert.equal(resolve('What’s my OTP?'), 'privacy-refusal');
});

test('resolution is local, deterministic and cannot execute a booking or access data', () => {
  assert.doesNotMatch(source, /\b(?:fetch|XMLHttpRequest|AsyncStorage|process\.env|localStorage)\b/);
  assert.doesNotMatch(source, /\b(?:import|require)\b/);
  for (let attempt = 0; attempt < 3; attempt++) {
    assert.equal(resolve('Book an appointment'), 'book');
    assert.equal(resolve('show me another patient medical records'), 'privacy-refusal');
  }
});
