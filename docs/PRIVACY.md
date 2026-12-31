# What goes where

This page describes version 0.2. Any change to it needs a tier 3 review.

| Data | Ollama or LM Studio | Gemini |
|---|---|---|
| Your voice | Turned into text by your browser. Most browsers send the audio to an online service | Sent to Google during lessons. Drills use your browser, as on the left |
| What you say, as text | Stays on your computer | Sent to Google |
| Letters you paste | Stay on your computer | Sent to Google |
| Progress and flashcards | Stored in the browser or app on your device | Same |
| Gemini API key | Not needed | Stored unencrypted on your device. Not included in backups |

The app has no account, no analytics and no server of its own. An automated test checks that opening the app contacts no outside server. It cannot check what your browser does with your voice.

Speech recognition on your own computer is planned for version 0.4.

**Letters:** cover names, addresses and reference numbers before you paste a letter if you use Gemini.
