"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../src/server.js"), "utf8");
const retiredFeatures = /\b(?:appointments?|queue|queues|booking|schedule|tawk)\b|home[ -]service/i;
const names = ["sanitizePlainText", "escapeHtml", "emailGreetingName", "patientWelcomeEmailHtml", "securityCodeEmailHtml", "passwordResetEmailHtml"];
const declarations = [...source.matchAll(/^(?:async )?function (\w+)\(/gm)];
const code = declarations.flatMap((match, index) => names.includes(match[1])
  ? [source.slice(match.index, declarations[index + 1]?.index ?? source.length)] : []).join("\n");
const emails = vm.runInNewContext(`${code}\n({ patientWelcomeEmailHtml, securityCodeEmailHtml, passwordResetEmailHtml })`, {
  challengeDurationLabel: "5 minutes", passwordResetDurationLabel: "15 minutes",
  securityCodeEmailLogoUrl: () => "https://example.test/logo.png",
});

test("patient welcome HTML and both plaintext sign-in variants describe only current mobile features", () => {
  const html = emails.patientWelcomeEmailHtml({ recipientName: "Synthetic Patient" });
  const plaintext = [...source.matchAll(/text: `(Hello, \$\{fullName\}![^\n]+)`,/g)].map(match => match[1]);
  assert.equal(plaintext.length, 2, "Google and email registration both have welcome text");
  for (const text of [html, ...plaintext]) {
    for (const feature of ["SMAPE", "MAPE", "notifications", "Staff Support"]) assert.ok(text.includes(feature), feature);
    assert.doesNotMatch(text, retiredFeatures);
  }
  assert.match(plaintext[0], /Google account/);
  assert.match(html, /class="email-content"/);
  assert.match(html, /max-width:480px/);
  assert.match(html, /Welcome to Alphastar/);
});

test("mobile security emails retain codes, expiry, safe names, and reset links without retired feature wording", () => {
  const recipientName = 'Synthetic <Patient> & "Name"';
  const welcome = emails.patientWelcomeEmailHtml({ recipientName });
  const security = emails.securityCodeEmailHtml({ recipientName, code: "012345" });
  const reset = emails.passwordResetEmailHtml({ recipientName, email: "patient@example.test", link: "https://example.test/reset?a=1&b=2" });
  for (const html of [welcome, security, reset]) {
    assert.doesNotMatch(html, retiredFeatures);
    assert.match(html, /Synthetic Patient &amp; &quot;Name&quot;/);
    assert.doesNotMatch(html, /<Patient>/);
  }
  assert.match(security, /012345/);
  assert.match(security, /5 minutes/);
  assert.match(security, /Never share this code/);
  assert.match(reset, /15 minutes/);
  assert.match(reset, /href="https:\/\/example.test\/reset\?a=1&amp;b=2"/);
});
