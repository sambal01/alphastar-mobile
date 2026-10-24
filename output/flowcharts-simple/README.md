# Alphastar Clinic - Simplified Landscape Flowcharts

Five manuscript overview figures: **one website sheet, two mobile sheets, and two desktop sheets**. There are no numbered continuation circles or numbered prefixes in the boxes.

## PNG images

- [Website - public access and help](website/website-public-overview-simple.png)
- [Mobile - access and security](mobile/mobile-access-security-simple.png)
- [Mobile - patient services](mobile/mobile-patient-services-simple.png)
- [Desktop - access and administration](desktop/desktop-access-administration-simple.png)
- [Desktop - clinic operations](desktop/desktop-clinic-operations-simple.png)
- [Download all five PNGs](../alphastar-simple-flowchart-pngs.zip)

The PNGs are 4800 x 3000 pixels. Use one original image per landscape manuscript page at approximately 24 cm wide, keeping its proportions and your school's required margins. Check the final print size; do not use contact-sheet thumbnails as figures.

## Editable versions

- [Website - one page](alphastar-website-simple.drawio)
- [Mobile - two pages](alphastar-mobile-simple.drawio)
- [Desktop - two pages](alphastar-desktop-simple.drawio)

Matching HTML and SVG files are also available for offline viewing and vector reuse.

## How the simplified diagrams work

- Direct arrows show navigation and outcomes. There are no numbered connectors or cross-page jumps.
- Double-sided process boxes summarize detailed registration, security, validation, save, or operational steps. They are not claims that every internal decision is drawn on these overview sheets.
- The access and function sheets are separate views of the same platform, not consecutive steps that a user must follow in manuscript order.
- Menu choices are alternatives; a user does not have to use every feature.
- The common result box means the actual outcome, including validation errors or failed saves. A failure is not a success and must be corrected/retried inside the relevant subprocess.

## Scope preserved

- Mobile appointments are home-service requests pending clinic confirmation, including the patient's statuses/history and allowed changes. They do not generate in-clinic queue tickets.
- In-clinic queues are managed on desktop, including service progress, confirmed cancellation and Now Serving updates.
- Patients submit/view their SMPE forms. Clinic personnel review the latest form, save allowed vital-sign changes and approve it; patient-entered answers remain read-only to reviewing staff. PDF access follows approval.
- Staff functions remain permission-limited. Admin-only account controls, slot configuration, reports and System Logs are labeled accordingly.
- Website help is rule-based public guidance; its download subprocess checks the official Android link. Mobile staff support is optional Tawk.to support.
- Reports and exports remain generated outputs, not stored Report entities.

The source scripts and `manifest.json` contain supporting notes for the summarized subprocesses. No application behavior or patient information was changed. The earlier export folder was empty when this set was rebuilt; these five figures do not depend on the earlier generated files.
