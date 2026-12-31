# PROJECT: deutsch-lehrerin

## Objective
A private, sovereign, and judgment-free German language mentor that lives entirely on the local machine. The goal is voice-first learning without depending on the cloud. docs/PRIVACY.md says what is true today.

## Sovereign Logic
- **Zero-Cloud Dependency**: Uses local LLM runners (Ollama/LM Studio) to ensure conversation data never leaves the hardware.
- **Local audio (planned)**: today speech recognition uses the browser, which may send audio online. See docs/PRIVACY.md.
- **Privacy by Design**: All transcripts, audio files, and progress metrics are stored in local application caches.

## Technical Stack
- **Framework**: React, TypeScript, Vite.
- **Desktop Wrapper**: Tauri.
- **AI Brain**: Ollama / LM Studio (Local LLMs).
- **Voice Stack**: browser speech features today. Whisper and a local German voice are planned.
- **Storage**: Local browser/app cache (Phase 2 plans for SQLite).
