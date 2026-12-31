# What goes where

This page describes version 0.3. Any change to it needs a tier 3 review.

| Data | Ollama or LM Studio | Claude or OpenAI | Gemini |
|---|---|---|---|
| Your voice | Turned into text by your browser. Most browsers send the audio to an online service | Same as on the left. Claude and OpenAI get the text, not the audio | Sent to Google during lessons. Drills use your browser |
| What you say, as text | Stays on your computer | Sent to Anthropic or OpenAI | Sent to Google |
| Letters you paste | Stay on your computer | Sent to Anthropic or OpenAI | Sent to Google |
| Progress and flashcards | Stored in the browser or app on your device | Same | Same |

## Your API key

- **Desktop app:** kept in your computer's own password store: Keychain on macOS, Credential Manager on Windows, Secret Service on Linux.
- **Browser:** forgotten when you close the tab. If you tick the box to keep it, it is stored unencrypted in that browser.
- It is sent only to the company it belongs to, and it is never part of a backup.

The app has no account, no analytics and no server of its own. An automated test checks that opening the app contacts no outside server. It cannot check what your browser does with your voice.

Speech recognition on your own computer is planned for version 0.4.

**Letters:** cover names, addresses and reference numbers before you paste a letter if you use an online AI.
