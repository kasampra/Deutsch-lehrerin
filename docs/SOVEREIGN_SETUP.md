# Use an AI on your own computer

You need two downloads: one to understand your voice, one to answer. After that a lesson works without internet. See [PRIVACY.md](PRIVACY.md).

## Listening

Under **Listening**, choose a download:

| | Size | For |
|---|---|---|
| **Careful** | 255 MB | Most computers. Mishears fewer words |
| **Quick** | 80 MB | Slower computers. Mishears more words |

On GitHub's modest test computer, a three-second sentence took about 5 seconds with **Careful** and under 2 seconds with **Quick**.

Both can still mishear you. If Frau Müller corrects something you did not say, check the transcript.

## Ollama

1. In the app, choose **Ollama**. If it is not installed yet, follow the link and install it.
2. Start it and press **Refresh**.
3. Press **Download qwen2.5:7b** (about 4.7 GB, once).

Small models make mistakes in German. If your computer has the memory, a larger model usually does better.

## LM Studio

1. Install [LM Studio](https://lmstudio.ai), download a model and load it.
2. Start its local server, and allow cross-origin requests (CORS) in the server settings.
3. In the app, choose **LM Studio** and press **Refresh**.

## Problems

- **"Frau Müller could not answer":** check that Ollama or LM Studio is running and the model is installed.
- **The app cannot reach Ollama:** opening the app from `localhost` normally works without extra settings. If you open it from another address, set `OLLAMA_ORIGINS` to exactly that address and restart Ollama. Do not set it to `*`, because then any website you visit could use your AI.
- **Nothing happens when you speak:** press **Mic Check**. It shows whether the microphone works and what turns your speech into text.
- **You have to wait long for an answer:** try the **Quick** download, or a smaller Ollama model.
- **You read the answers but hear nothing:** add a German voice in your system's language settings and restart the app.
