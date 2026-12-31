# What goes where

This page describes version 0.4. Any change to it needs a tier 3 review.

| Data | Ollama or LM Studio | Claude or OpenAI | Gemini |
|---|---|---|---|
| Your voice, with a speech download | Stays on your computer | Stays on your computer. Claude and OpenAI get the text | Sent to Google during lessons. In drills it stays on your computer |
| Your voice, with the browser's service | Most browsers send the audio to an online service | Same as on the left. Claude and OpenAI get the text, not the audio | Sent to Google during lessons. Drills use the browser's service |
| What you say, as text | Stays on your computer | Sent to Anthropic or OpenAI | Sent to Google |
| Letters you paste | Stay on your computer | Sent to Anthropic or OpenAI | Sent to Google |
| Progress and flashcards | Stored in the browser or app on your device | Same | Same |

## Your API key

- **Desktop app:** kept in your computer's own password store: Keychain on macOS, Credential Manager on Windows, Secret Service on Linux.
- **Browser:** forgotten when you close the tab. If you tick the box to keep it, it is stored unencrypted in that browser.
- It is sent only to the company it belongs to, and it is never part of a backup.

The app has no account, no analytics and no server of its own. An automated test checks that opening the app contacts no outside server. It cannot check what your browser does with your voice.

## Listening on your own computer

Under **Listening** you can download a speech model. It comes from Hugging Face, which sees your internet address during the download, as with any website. After that your voice is turned into text on your computer. An automated test holds a spoken lesson with the internet cut off and checks that no outside server is contacted.

If you do not download a model, the app uses the browser's service where there is one. The screen says which of the two is active.

## The teacher's voice

The app reads answers aloud with a voice from your system. It prefers one that works without internet. If only an online voice is installed, your browser may send the teacher's answer to the company behind that voice.

**Letters:** cover names, addresses and reference numbers before you paste a letter if you use an online AI.
