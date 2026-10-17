# Dependency security review — 2026-10-17

Scope: dependency review and an authenticator-only backend release. No live patient enrollment, Firebase rule deployment or APK distribution is included.

## What changed

- Mobile backend: update Nodemailer to 10.1.2 and refresh compatible patched proxy-addr, gRPC, qs and brace-expansion dependencies.
- Scope UUID 11.1.1 overrides to gaxios and teeny-request. These CommonJS consumers only call UUID v4; compatibility tests exercise their installed resolution.
- Mobile build tooling: update available shell-quote, brace-expansion, compression and source-map-js fixes. Scope UUID 11.1.1 to Xcode tooling and test identifier generation. Expo/React Native versions remain unchanged.
- Desktop backend: apply the same email/HTTP security fixes and shared authenticator access guard. Publishing a private source repository does not create a hosted desktop service.

The mobile backend audit reports zero known vulnerabilities after these updates. Audit results are point-in-time findings, not proof that a system is vulnerability-free. New findings can be published later.

## Remaining mobile build-tool warnings

The app root audit still reports 44 high-severity package findings inherited from two underlying advisories. Neither currently has a patched upstream version:

- braces 3.0.3: [GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm), deeply nested brace patterns can exhaust the stack. It is used through micromatch/Metro tooling. Do not process untrusted build patterns or expose the development server publicly.
- node-forge 1.4.0: [GHSA-86w9-cpqp-85rv](https://github.com/advisories/GHSA-86w9-cpqp-85rv), crafted RSA signatures can bypass the affected verifier. It is used by Expo CLI/certificate tooling. Do not treat this review as approval for signing or OTA verification workflows that depend on that verifier.

There are no critical root findings after the available updates. The backend installation is separate and does not include either unpatched library. Do not suppress audit output, replace these libraries with incompatible aliases, or patch installed node_modules to make the counts look clean. Track upstream fixes, assess the actual build/signing workflow, and review again before a patient-facing APK/activation.

## Verification and rollout

Run backend tests, app tests/typechecks and dependency compatibility checks before publishing. SMTP regression tests compile synthetic messages into memory without contacting an email provider. Authenticator tests use synthetic users and never enroll a real patient.

Keep PATIENT_AUTHENTICATOR_ENABLED=false. The mobile UI changes, SMPE/queue changes and Firebase rules are excluded from the authenticator-only backend commit. A compatible APK, all three Firebase rules, stable server key and an approved rollout are still prerequisites for enrollment.
