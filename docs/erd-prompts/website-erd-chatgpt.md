# Alpha Star Website: matching visual content-model prompt

Attach the reference picture in ChatGPT, then copy everything between START PROMPT and END PROMPT.

START PROMPT

Create an **Alpha Star Website - Conceptual Content Model** using the table-shaped boxes and relationship-line style in my attached picture. Focus on public website content, without backend or database explanations.

The website presents clinic information, services, FAQs, contact details, mobile-app download information, public chatbot guidance and legal pages. It does not provide patient-account management, direct appointment booking or private medical-record access.

VISUAL STYLE
- White background, thin dark borders and rectangular entity-style boxes.
- Centered titles and three aligned columns: Data Type | Attribute Name | Key.
- Very pale gray/lavender alternating rows.
- Thin right-angle connectors with short, understandable labels.
- Consistent font sizes, equal row heights and balanced spacing.
- No overlapping boxes, clipped text, architecture icons or decorative illustrations.
- Match the picture's appearance only, not its telecom, invoice or router content.

CONTENT CONCEPTS
Use these as conceptual content boxes, not as verified stored tables:

1. ClinicInformation: clinicName, description, address, operatingHours, contactNumber, email.
2. ServiceInformation: serviceName, description, category.
3. FAQItem: question, answer.
4. ChatbotTopic: topicName, guidanceText, language.
5. AppDownloadInformation: appName, platform, downloadLinkAvailability.
6. LegalInformation: documentTitle, documentType, content.

ACCURACY
- Title this figure Conceptual Content Model, not Implemented Database ERD.
- Stored PK/FK identifiers for these concepts have not been verified. Leave the Key column blank or use a dash; do not invent IDs or constraints merely to match the picture.
- Use ClinicInformation as a conceptual grouping for the published content. Any contains/presents connections are content associations, not proven stored relationships.
- ChatbotTopic represents predefined public guidance, not stored conversations.
- Do not add Patient, Account, Appointment, MedicalRecord, Inventory, ChatMessage or HeartReaction entities.
- Add a small legend: Content concepts only; not a verified stored schema.
- If I require a true PK/FK ERD, explain briefly that verified entity identifiers and relationships are still needed. Do not mislabel a content model as an implemented ERD.
- Do not put API routes, credentials, deployment details, browser storage or technical services into the figure.

OUTPUT
Provide the finished matching visual content model if rendering is supported. Otherwise provide editable diagram code, clearly labeled as unrendered. Keep the explanation to three sentences or fewer.

Keep its visual appearance consistent with the separate mobile and desktop ERDs, while keeping the website figure accurately labeled as a conceptual content model.

END PROMPT
