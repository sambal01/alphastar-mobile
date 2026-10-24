# Alpha Star DFD prompts — Levels 0, 1 and 2

These are copy-ready prompts, not generated DFD images or application changes.

## Use

1. Attach your DFD reference picture in ChatGPT.
2. Copy the text between START PROMPT and END PROMPT from one file below.
3. Send each platform prompt separately.

- [Website DFD prompt](website-dfd-chatgpt.md): context, main functions and a Level 2 public-help breakdown — three figures.
- [Mobile DFD prompt](mobile-dfd-chatgpt.md): context, main functions and separate Level 2 booking/SMPE breakdowns — four figures.
- [Desktop DFD prompt](desktop-dfd-chatgpt.md): context, main functions and separate Level 2 queue/medical-record/inventory breakdowns — five figures.

## Layout and modeling choices

- Level 0 means the single-process context diagram in these prompts. Level 1 decomposes it into main functions; each Level 2 figure refines one named Level 1 parent.
- Logical business data flows are distinct from navigation/control-flow arrows. Each arrow needs a direction and a data label; every process must have meaningful input and output.
- The reference's monochrome, compartmented rectangular appearance is retained, but the prompts require consistently visible lines, arrowheads and spacing. Separate figures keep Level 2 details readable.
- Plain-language names accompany ordinary process/store numbers. Unexplained continuation codes such as D2-A/D2-R are excluded.
- Mobile and desktop repeat shared logical data stores where relevant; they do not represent separate databases. The platform views include their supporting operations, not just the client UI binary. Cross-platform updates are read through shared records, not a fabricated direct client connection.
- Website public-information/help/download flows use read-only static content/configuration. A DFD can model these data flows without inventing a patient, chat or download-history database. Optional website reactions/analytics are outside this supplied clinic-business scope; their backend storage has not been established here.
- The mobile study scope remains home-service booking without mobile live queue tracking. Existing queue-related source is not removed or changed by these prompts.
- Reports are derived aggregates, while PDFs/Excel files are outputs. No stored Report or ExportHistory entity is invented.

The prompts explicitly separate scope, notation, level boundaries and output checks, following [official OpenAI prompting guidance](https://learn.chatgpt.com/docs/prompting).

## Read-only source checks

No production data, credentials or private patient records were opened. Checks used application source only:

- Mobile `src/App.tsx`, `src/lib/api.ts`, `src/lib/booking.ts` and `src/lib/clinicAssistant.ts`: patient functions, booking/SMPE requests, notice access and rule-based guidance.
- Mobile backend `backend/src/scheduling-routes.js`, `backend/src/smpe-routes.js` and `backend/src/queue-routes.js`: validated booking/reservation changes, SMPE revisions/reviews, notice/audit effects and separation of home service from clinic queues.
- Desktop `C:\capstone\alphastar-desktop\src\app.js` and `src/js/firebase-service.js`: role-based functions and shared record collections.
- Desktop `C:\capstone\alphastar-desktop\src\js\clinic-reports.js`: aggregate report inputs, current-status counts and current-inventory limitations.
- Website `C:\capstone\alphastar-web\index.html`, `assets/js/main.js`, `assets/js/clinic-assistant.js`, `assets/js/clinic-assistant-flow.js` and `assets/js/faq.js`: public content, local help, temporary browser chat state and conditional official APK link.

Only these documentation files were added. Existing flowchart/ERD prompts and application code were left unchanged.
