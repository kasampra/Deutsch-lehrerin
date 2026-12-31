# How we deliver

From idea to release, for people and for AI assistants. Skills guide, CI enforces, a person decides.

## Risk tiers

| Tier | Use it for | Needs |
|---|---|---|
| 1 | One clear change, up to 100 lines | Tests pass |
| 2 | Most features and fixes | Tier 1, a linked issue, and the riskiest part explained in the author's own words |
| 3 | Learner data, privacy, the letter explainer, dependencies, the desktop shell, CI and agent settings | Tier 2, a security review and a rollback plan |

The PR gate forces tier 3 for the paths in `.github/ai-risk.json`.

## Stages

1. **Ready:** the issue says what a learner can do afterwards.
2. **Design:** use `/grill-with-docs` for open questions, then `/to-spec` and `/to-tickets`.
3. **Build:** a failing test first. `/implement` does one ticket per chat.
4. **Review:** `code-review`, plus the `security-reviewer` agent for tier 3. While there is one maintainer, wait a day and read the full diff again before merging a tier 3 change.
5. **Regression:** `scripts/verify.sh` runs every unit test and every learner journey in a real browser. It replaces a staging environment.
6. **Release:** see below.
7. **Learn:** every confirmed bug gets a test that fails without the fix.

## German content

Copilot or another AI may draft and check lessons. Mark that content "AI-checked". Before version 1.0, a qualified teacher reviews the B1 course and the mock exams.

## Release

1. Set the same version in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`.
2. Do one real lesson with a microphone, once with Ollama and once with Gemini. Automated tests use stand-ins for both.
3. Push a tag such as `v0.2.0`. CI runs all tests, builds the installers and creates a **draft** release.
4. Install the draft on a real computer, write the notes, then publish.

**Rollback:** mark the bad release as a pre-release, point people to the previous one, then publish a fix.
