# Use an AI on your own computer

With Ollama or LM Studio, what you say is answered on your computer. Your browser may still send your voice online to turn it into text. See [PRIVACY.md](PRIVACY.md).

## Ollama

1. Install [Ollama](https://ollama.com) and start it.
2. Download a model: `ollama pull qwen2.5:7b`
3. In the app, choose **Ollama**, press **Test Connection** and pick your model.

Small models make mistakes in German. If your computer has the memory, a larger model usually does better.

## LM Studio

1. Install [LM Studio](https://lmstudio.ai), download a model and load it.
2. Start its local server, and allow cross-origin requests (CORS) in the server settings.
3. In the app, choose **LM Studio** and press **Test Connection**.

## Problems

- **"Frau Müller could not answer":** check that Ollama or LM Studio is running and the model is installed.
- **The app cannot reach Ollama:** opening the app from `localhost` normally works without extra settings. If you open it from another address, set `OLLAMA_ORIGINS` to exactly that address and restart Ollama. Do not set it to `*`, because then any website you visit could use your AI.
- **Nothing happens when you speak:** press **Mic Check** and use Chrome or Edge.
