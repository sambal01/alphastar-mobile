# Alpha Star reference-style flowchart prompts

These are three standalone prompts, not rendered diagrams. They describe user actions and system responses rather than database entities or backend architecture.

## How to use

1. Attach your flowchart reference picture in ChatGPT.
2. Open one prompt below and copy everything between START PROMPT and END PROMPT.
3. Send the prompts separately so each platform gets its own diagram.

- [Website prompt](website-flowchart-chatgpt.md)
- [Desktop prompt](desktop-flowchart-chatgpt.md)
- [Mobile prompt](mobile-flowchart-chatgpt.md)

The prompts separate visual instructions, platform workflows and connector checks, following [OpenAI's prompting guidance](https://learn.chatgpt.com/docs/prompting). Rendering is requested conditionally; the receiving chat should not claim an image was generated if it only provides code.

Rendered diagrams should use plain-language action labels and direct arrows, without visible reference codes such as D2-A or D2-R. Mermaid can still use internal node IDs, but those must not appear as labels in the diagram. The platform workflows are unchanged by this labeling update.

## Scope and source checks

The mobile presentation follows your confirmed scope: home-service requests only, with in-clinic queues shown in the desktop flow. Queue-related mobile code still exists; creating these prompts does not remove or change application features. The website stays a public information/help/download flow, not a private patient portal.

Read-only checks included:

- Mobile `src/App.tsx`: email signup/OTP, Google profile completion, PIN gates, optional authenticator checks, patient screens and support integration.
- Mobile `src/lib/clinicAssistant.ts`: built-in rule-based topic matching and guidance.
- Desktop `C:\capstone\alphastar-desktop\src\app.js`: role-based workspace modules, Medical Records views and clinic workflows.
- Desktop `C:\capstone\alphastar-desktop\src\js\firebase-service.js`: sign-in and account checks.
- Website `C:\capstone\alphastar-web\index.html` and `assets/js/main.js`: public sections and conditional official app-download link.
- Website `C:\capstone\alphastar-web\assets/js/clinic-assistant.js`: public automated guidance and its limits.

Only these documentation files were added or updated. No application code, live accounts or patient records were modified.
