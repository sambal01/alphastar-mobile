# Reference-style Alpha Star diagram prompts

The prompts now focus on the user's reference style: rectangular table-shaped boxes, aligned attribute rows, logical data types, justified PK/FK labels, pale alternating rows and crow's-foot relationship lines.

## Use

1. Attach the reference picture in the ChatGPT conversation.
2. Open a prompt and copy the text between START PROMPT and END PROMPT.
3. Send each platform prompt separately.

- [Mobile visual ERD prompt](mobile-erd-chatgpt.md)
- [Desktop visual ERD prompt](desktop-erd-chatgpt.md)
- [Website matching content-model prompt](website-erd-chatgpt.md)

## Scope

Mobile and desktop use simplified logical clinic entities rather than storage paths or backend details. Friendly labels such as SMPERecord and Medicine represent existing concepts, not newly implemented tables. These diagrams remain platform views of the same clinic system.

The website uses matching visual boxes in a clearly labeled conceptual content model. It does not invent patient accounts, bookings, stored conversations or verified PK/FK constraints for static content.

These files contain prompts, not rendered diagrams. No application code was changed. The earlier backend-oriented copy has been replaced with visual instructions and concise outputs, following [official OpenAI prompting guidance](https://learn.chatgpt.com/docs/prompting).
