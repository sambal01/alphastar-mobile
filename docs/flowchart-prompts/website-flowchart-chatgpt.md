# Alpha Star Website: reference-style flowchart prompt

Attach your reference picture in ChatGPT, then copy the text between START PROMPT and END PROMPT.

START PROMPT

Create a separate **Alpha Star Website System Flowchart** using the visual style of my attached picture. Copy its appearance only; do not copy its example workflow or incorrect connectors. Show user actions and system responses, not an ERD, database diagram, backend architecture or screen wireframe.

VISUAL STYLE
- White background, small but readable black text, thin dark outlines and generous spacing.
- Compact top-to-bottom layout with neatly aligned branches.
- Ovals for Start/End, rectangles for actions, parallelograms for input/output and diamonds for conditions.
- Thin directional arrows with right-angle routing. Avoid overlapping shapes, crossing labels and decorative icons or colors.
- Connect shapes directly with arrows; do not use coded continuation circles or off-page connector symbols.
- Do not display reference codes such as D2-A, D2-R, A1 or B2, or numbered prefixes inside shapes. Use short, plain-language labels such as Homepage, Ask a question, Download app and Return to website navigation.
- Mermaid node IDs may exist internally in the code, but every rendered node must have an explicit, readable label without those IDs. Return arrows must point to the actual destination shape, not a floating code. Adjust spacing or canvas size when needed.

WEBSITE WORKFLOW
1. Start -> Open the public website -> Display homepage -> Choose a website function.
2. Information branch: browse clinic information, services, operating hours, location, contact details or FAQs -> Display the selected information -> Return to website navigation.
3. Chatbot branch: open the built-in help chatbot -> Select a topic or enter a question -> Is the question supported? Yes: display the relevant rule-based answer. No: display available help topics or clinic contact guidance. Both paths return to the chat, where the visitor can ask another question or close the chat and return to navigation.
4. App-download branch: select Download App -> Is an official download link available? Yes: open the official Android app download link. No: display download-unavailable guidance. Return to website navigation; do not automatically install the app, create an account or enter a mobile dashboard.
5. Contact branch: view clinic contact information -> Optionally open the chosen external contact channel -> Return to website navigation.
6. Continue browsing? Yes: return to website navigation. No: leave the website -> End.

ACCURACY AND CONNECTOR RULES
- The website is public: do not add patient login, Logout, direct appointment booking, appointment confirmation, private medical records or patient queue lookup.
- The built-in automated chatbot uses rule-based guidance. Do not label it as Tawk.to AI or show it booking visits or changing patient accounts.
- Label both outputs of every binary decision Yes and No. Label navigation branches with the chosen function instead of forcing them into a Yes/No decision.
- An unsupported question must not lead to a successful booking or private-record screen.
- Chat closure returns to website navigation, not to login. The final End means leaving the website.
- Use explicit arrows and clear return paths; no dangling lines or coded connector labels.
- Do not add features just to make the diagram resemble the example.

OUTPUT
Provide one clean rendered flowchart if supported, plus editable Mermaid flowchart TD code. If you cannot render it, provide the code and clearly say it is unrendered. Keep explanations to three sentences or fewer. Check all arrows, decision labels and direct return paths before presenting the result. No internal node IDs or coded connector labels should appear in the rendered diagram.

END PROMPT
