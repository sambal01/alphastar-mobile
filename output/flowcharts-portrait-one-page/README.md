# Alpha Star Clinic - One Portrait Page per Platform

Three single-page overview flowcharts, with short labels, direct arrows and no numbered continuation circles.

## PNG images

- [Website](website/alphastar-website-portrait.png)
- [Mobile](mobile/alphastar-mobile-portrait.png)
- [Desktop](desktop/alphastar-desktop-portrait.png)
- [Download all three PNGs](../alphastar-one-page-portrait-pngs.zip)

Each original image is 3000 x 4500 pixels. In the manuscript, use one original PNG per portrait page at about **15 cm wide**, keeping its proportions. The figure is then about 22.5 cm tall, leaving room for the caption on a typical A4 page subject to your school's margins. The main labels are approximately 11-point text at that size; check the final printed/exported manuscript at actual size.

## Editable files

- [Website draw.io](alphastar-website-portrait.drawio)
- [Mobile draw.io](alphastar-mobile-portrait.drawio)
- [Desktop draw.io](alphastar-desktop-portrait.drawio)
- [Download all three editable files](../alphastar-one-page-portrait-editable.zip)

The matching SVGs support vector reuse. The HTML files can be opened offline in a browser.

## Reading the overview

- Double-sided rectangles are subprocesses that summarize the detailed checks/actions; this is not a full expansion of every internal decision.
- The function boxes are alternatives offered by the menu, not a mandatory sequence through every feature.
- The outer branching lines lead into functions; the inner lines return their outcomes to the result view.
- Yes/No branches are shown for access and exit decisions. Failed access returns to sign-in/recovery, not the dashboard.
- The result box shows the real outcome. Validation errors, failed saves and cancellations are handled in the relevant subprocess and must not be reported as success.

## Scope retained

The website displays public information, rule-based help and the official Android download link. Mobile bookings are home-service requests pending clinic confirmation, separate from desktop in-clinic queues. Patients submit/view their SMPE forms; clinic staff review/approve them, and PDF access follows approval. Desktop functions remain role-limited, with Admin-only setup, reports and System Logs labeled on the diagram. Reports/exports are derived outputs, not stored Report entities.

Email OTP registration, Google profile completion, optional authenticator verification, PIN enrollment/unlock, verified recovery, and detailed clinic task validation are summarized rather than deleted or bypassed. More detailed supporting notes are stored in `manifest.json` and the builder script. No application code or patient records were changed.
