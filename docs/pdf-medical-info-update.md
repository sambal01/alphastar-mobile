# Medical Info Form and PDF templates

The mobile workspace now has Home, Records, Form, and Profile. Form opens Medical Info Form, beginning with a patient-type selector. Student opens SMAPE; Non-student opens MAPE. Each type keeps its own existing encrypted draft. Form has no search, template landing cards, or safety banner. Records contains the saved-form View/edit cards, Medical Forms History, the existing safety banner, and released clinical results. Profile no longer contains medical-history menu entries.

Patient Information uses full-width white field cards without changing the existing controls. MAPE now asks for the fields actually printed in the supplied PDF, including Present Address and Requested By. Last Menstrual Period is optional and separate from the 25 Yes/No questions. Patients still cannot enter clinical vital signs.

The optional 1x1 photo is selected locally, square-cropped and resized to 300x300 JPEG before saving. It is bounded and validated by the clinic backend, kept with the private medical record, and included in completed-form snapshots. It is not a public asset, chatbot attachment, or profile photo. Older clients that omit the property preserve an existing saved photo.

SMAPE.pdf and MAPE.pdf are the canonical export templates. Their actual named AcroForm fields are filled locally; PNG files derived from those PDFs are only screen previews. Patient answers, split systolic/diastolic values, all 25 medical-history radio groups, and the photo are mapped to the supplied PDF coordinates. Interactive fields are preserved. Long answers and additional saved medical-history details use continuation pages containing the supplied answers, rather than being silently truncated. No generated confidentiality footer, revision caption, or page-number caption is added.

The same PDF-filling module and layout manifest are used by desktop. Incremental source-PDF object generations are renumbered before export so the canonical field tree, widget values, and appearances agree in independent readers. Desktop current-chat heading/toggle no longer has an unread dot; patient-level unread state and history notifications remain separate.

Website/mobile staff feedback is appended inside the existing message scroller. The transcript remains visible, feedback is optional, Continue returns to the composer, and a confirmed end returns to the existing bot menu. Prepare a Support Message is absent from the mobile main menu; the website main menu already omits it. Contextual draft guidance is retained.

Validation uses synthetic data only: mobile form/draft/history/chat tests, backend ownership and approval tests, desktop chat/export tests, a four-file PDF field/widget/appearance inspection, responsive desktop preview checks, and website feedback browser checks at 320, 390 and 820 pixels. Android Metro export includes both PDF and PNG assets.

These are source changes, not a release. Deploy the mobile backend for the added MAPE fields/photo validation, rebuild Android with the new Expo image-manipulator native module, package desktop with the PDF assets/dependency, and publish the website changes together. No live patient data, approvals, account access, or Firebase rules were changed for this update.
