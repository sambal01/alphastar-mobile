# Alpha Star Website: reference-style DFD prompt

Attach the DFD reference picture in ChatGPT. Copy the text between START PROMPT and END PROMPT and send it separately from the desktop and mobile prompts.

START PROMPT

Create **Alpha Star Website Data Flow Diagrams (DFDs)** using the simple black-and-white visual style of my attached picture. Use the picture for appearance only. Correct its DFD notation, missing arrowheads and unlabeled lines rather than reproducing its mistakes. Follow the supplied business scope; do not claim to have inspected local projects you cannot access.

PRESENTATION AND LINE STYLE
- White background, black text, thin dark rectangular shapes and a centered bordered title for each sheet.
- Use consistent Gane–Sarson-style notation: plain rectangles for external entities, rectangular process boxes with a number/header compartment, and open-ended data-store rectangles with a small identifier compartment. Use readable store names beside identifiers.
- Use the same visible dark stroke weight throughout, approximately 1.5–2 px at normal export size. All data-flow lines must have clear arrowheads and short labels beside them.
- Use horizontal/vertical right-angle connectors, consistent spacing and readable text. Route lines outside shapes and labels. Avoid overlapping arrowheads and crossings; enlarge the canvas rather than shrinking the text.
- Draw opposing flows as separate labeled arrows. A crossing is not a junction. Never use a plain line with an unclear direction.
- Use normal DFD process numbers such as 1.0 and 2.1. Do not use unexplained connector codes such as D2-A or D2-R, continuation circles, icons or decorative colors.

NOTATION AND LEVELS
- Use this naming convention: **Level 0 = context diagram**, **Level 1 = main processes**, **Level 2 = decomposition of a selected Level 1 process**.
- Level 0 has exactly one process numbered 0 and no internal data stores. Level 1 processes are 1.0, 2.0 and 3.0. Level 2 subprocesses of 2.0 are 2.1, 2.2 and 2.3; they are not additional Level 1 processes.
- This is a DFD, not a navigation flowchart: no Start/End, decision diamonds, Yes/No branches, login loops or page-navigation arrows.
- Name processes with verb phrases and flows with noun phrases, such as Public information request, Selected topic and Public answer.
- Every process must transform input data into output data. Do not draw external entity-to-store, store-to-store or external entity-to-entity flows.
- Balance each child diagram with its parent: preserve the same boundary inputs, outputs and external parties. A Level 2 sheet may show only the stores and interfaces belonging to its parent process.

CONFIRMED WEBSITE SCOPE
The public website presents clinic information, services, operating hours, contact details and FAQs; provides a built-in rule-based help chatbot; and provides an official Android app-download link when configured. Its public help cannot access private patient bookings or records. These core content/help/download functions use static website assets and configuration; do not invent a patient database, saved chat database or mobile-app database for them. Temporary browser conversation state is not evidence of a persistent chat-history store.

LEVEL 0 — WEBSITE CONTEXT
- External entity: Visitor / Public User. A registered patient browsing the public website is the same public-user role, not an authenticated patient portal.
- Single process: 0 — Alpha Star Public Website.
- Visitor -> system: Public information requests, Help questions and topic/language preferences, App-download requests.
- System -> visitor: Clinic information and contact details, Public help answers, Official download link or availability information.
- The chatbot is an internal website function, not an external entity.

LEVEL 1 — MAIN PROCESSES
- **1.0 Present Clinic Information:** accept an information request; read relevant public clinic content; return the requested information, FAQ or contact details.
- **2.0 Answer Public Inquiries:** accept a question/topic and language preference; use the local help rules and public information; return supported guidance or a fallback/contact response.
- **3.0 Provide App-Download Information:** accept an app-download request; read official download configuration; return the official link when present or download-unavailable guidance. Returning a link does not automatically install the mobile app or register a patient.
- **D1 Public Website Content and Help Configuration:** a logical read-only source grouping static clinic content, FAQ/help rules and download configuration. Label it **Static assets/configuration — not a patient database**. Each process reads the relevant portion; none writes a booking, chat transcript or download record into this source.

LEVEL 2 — DECOMPOSE 2.0 ANSWER PUBLIC INQUIRIES
Show this as a separate sheet titled **LEVEL 2 — 2.0 Answer Public Inquiries**.
- 2.1 Interpret Question and Topic: receive the visitor's question/topic and language preference; produce topic and language information.
- 2.2 Select Relevant Guidance: receive interpreted topic data and read the relevant help rules/public content from D1; produce matching guidance or fallback guidance.
- 2.3 Prepare Public Reply: receive the selected guidance; return the public answer, supported topics or clinic contact guidance to the visitor.
- Keep the parent boundary balanced: the same question/preferences enter and the same public-answer category leaves. D1 remains read-only. Do not add an unrelated account or booking process at Level 2.

OUTPUT AND CHECKS
Provide three separate figures: Level 0, Level 1 and the Level 2 decomposition above. Do not combine levels with arrows between them. Provide a rendered image if supported and editable draw.io XML or a .drawio file with one page per figure. If file creation/rendering is unavailable, provide editable diagram source or clearly organized node/flow specifications and state what is unrendered. Do not claim an image or file was produced when it was not.

Before presenting, check every arrow's direction and data label, every process's input/output, parent-child balancing and text visibility. Preserve the reference's simple appearance without copying its unsupported Chatbot DB, Mobile App DB or Save processes. Keep accompanying explanations brief.

END PROMPT
