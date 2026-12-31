# Contributing

## Correct the German

You do not need to code. Open an issue with the text, what is wrong and the right version. Lessons and exam tasks must be your own work. Do not copy from textbooks or official practice exams.

## Change the code

1. Open an issue first for anything larger than a small fix.
2. Install with `npm install` and start with `npm run dev`.
3. Write a test that fails, then the change that makes it pass.
4. Run `bash scripts/verify.sh`. CI runs the same file.
5. Open a PR and fill in the template.

The first run of the browser tests needs `npx playwright install chromium`. To use the Chrome you already have, set `PW_CHANNEL=chrome`.

How changes move from idea to release is in [docs/DELIVERY.md](docs/DELIVERY.md). Contributions are licensed under GPL-3.0-or-later.
