# Deutsch-lehrerin

A free, open-source German tutor. Talk to an AI teacher, get your mistakes corrected, and review them later as flashcards.

**Status:** version 0.4, an early release. The aim is a complete path to the B1 exam. See [Roadmap](#roadmap).

## What it does today

- **Conversations** in six situations, including the Bürgeramt, the doctor, a flat viewing, a job interview and planning together for the B1 speaking exam
- **Corrections** as you speak, saved as flashcards that come back when you need them
- **Listening on your own computer**, after one download, so your voice does not leave it
- **Session report** with strengths and weak points, plus practice sentences for them
- **Grammar drills** for articles, cases and prepositions
- **Letter explainer** for official German letters
- **Backup** of your progress to a file

The app is an AI tutor, so it can be wrong. Report scores are estimates, not exam results. It is not affiliated with the Goethe-Institut, ÖSD or telc, and it cannot issue certificates.

## Your data

Lessons and progress are stored on your device. For a lesson that stays on your computer completely, choose Ollama or LM Studio **and** a download under **Listening**. Without that download, most browsers send your voice to an online service. Read [what goes where](docs/PRIVACY.md).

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
| **Ollama** (on your computer) | [Ollama](https://ollama.com). The app downloads the AI model for you |
| **LM Studio** (on your computer) | [LM Studio](https://lmstudio.ai) with a model loaded and its server started |
| **Claude** (online) | An API key from the [Claude Console](https://platform.claude.com/settings/keys). A Pro or Max plan does not work |
| **OpenAI** (online) | An [OpenAI API key](https://platform.openai.com/api-keys) |
| **Gemini** (online) | A [Gemini API key](https://aistudio.google.com/apikey) |

Online providers charge your account for what you use. Set a spending limit there before you start.

The desktop app can be built from this repository. There are no installers yet, because spoken lessons are not tested in it. On Linux it also has no voice, so you read the answers. Use Chrome or Edge for now.

Trouble connecting? See the [local setup guide](docs/SOVEREIGN_SETUP.md).

## Roadmap

| Version | Adds |
|---|---|
| 0.5 | Placement test and the first B1 lessons |
| 0.6 | A full B1 mock exam |
| 1.0 | A complete path from A2 to ready for the B1 exam |

## Take part

Bug reports, ideas and corrections to the German are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems [privately](SECURITY.md).

## Licence

[GPL-3.0-or-later](LICENSE). The speech models are Whisper by OpenAI (Apache 2.0) and Silero VAD (MIT), downloaded from Hugging Face and not part of this repository. The Copilot skills in `.github/skills` are by Matt Pocock under the MIT licence.

Created by Praveen Kasam, part of OwnYourIntelligence.
