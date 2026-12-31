# Coding standards

For reviews. If a linter or test can check it, use that instead.

1. Never show an invented answer. If the AI is missing or fails, say so.
2. Check every AI reply before showing or storing it. Models leave fields out.
3. Everything on screen about privacy matches `docs/PRIVACY.md`.
4. Do not claim to measure what we cannot, such as pronunciation from a transcript or a CEFR level from an AI score.
5. Prompts live in one place. All providers behave the same.
6. Release the microphone when a session ends, whatever ended it.
7. No `any`, except for browser speech features that TypeScript does not describe.
8. Tests cover what a learner sees, not how the code is built inside.
