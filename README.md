# Deutsch-lehrerin

A free, open-source German tutor. Talk to an AI teacher, get your mistakes corrected, and review them later as flashcards.

**Status:** version 0.3, an early release. The aim is a complete path to the B1 exam. See [Roadmap](#roadmap).

## What it does today

- **Conversations** in six situations, including the Bürgeramt, the doctor, a flat viewing, a job interview and planning together for the B1 speaking exam
- **Corrections** as you speak, saved as flashcards that come back when you need them
- **Session report** with strengths and weak points, plus practice sentences for them
- **Grammar drills** for articles, cases and prepositions
- **Letter explainer** for official German letters
- **Backup** of your progress to a file

The app is an AI tutor, so it can be wrong. Report scores are estimates, not exam results. It is not affiliated with the Goethe-Institut, ÖSD or telc, and it cannot issue certificates.

## Your data

Lessons and progress are stored on your device. **Your voice may not stay there:** the browser turns speech into text, and most browsers use an online service for that. This is true even with a local AI. Read [what goes where](docs/PRIVACY.md).

## Run it

You need [Node.js](https://nodejs.org) 22.13 or newer in the 22 series, or 24 and above, and Chrome or Edge.

```bash
git clone https://github.com/kasampra/Deutsch-lehrerin.git
cd Deutsch-lehrerin
npm install
npm run dev
```

Open http://localhost:5173, then choose your AI:

| | You need |
|---|---|
| **Ollama** (on your computer) | [Ollama](https://ollama.com) and a model: `ollama pull qwen2.5:7b` |
| **LM Studio** (on your computer) | [LM Studio](https://lmstudio.ai) with a model loaded and its server started |
| **Claude** (online) | An API key from the [Claude Console](https://platform.claude.com/settings/keys). A Pro or Max plan does not work |
| **OpenAI** (online) | An [OpenAI API key](https://platform.openai.com/api-keys) |
| **Gemini** (online) | A [Gemini API key](https://aistudio.google.com/apikey) |

Online providers charge your account for what you use. Set a spending limit there before you start.

The desktop app can be built from this repository, but it cannot hold spoken lessons yet, because its built-in browser may have no speech recognition. Use Chrome or Edge until version 0.4.

Trouble connecting? See the [local setup guide](docs/SOVEREIGN_SETUP.md).

## Roadmap

| Version | Adds |
|---|---|
| 0.4 | One-click local setup, with speech that works offline |
| 0.5 | Placement test and the first B1 lessons |
| 0.6 | A full B1 mock exam |
| 1.0 | A complete path from A2 to ready for the B1 exam |

## Take part

Bug reports, ideas and corrections to the German are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems [privately](SECURITY.md).

## Licence

[GPL-3.0-or-later](LICENSE). The Copilot skills in `.github/skills` are by Matt Pocock under the MIT licence.

Created by Praveen Kasam, part of OwnYourIntelligence.
