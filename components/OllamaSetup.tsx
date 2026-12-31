import React, { useEffect, useRef, useState } from 'react';
import { DEFAULT_MODELS } from '../services/aiProvider';
import { downloadOllamaModel } from '../services/ollamaSetup';
import { ProviderType } from '../types';

interface OllamaSetupProps {
  running: boolean;
  onInstalled: (model: string) => void;
}

const MODEL = DEFAULT_MODELS[ProviderType.OLLAMA];
const gigabytes = (bytes: number) => (bytes / 1_000_000_000).toFixed(1);

/** Guides the learner from nothing to a working AI on their own computer. */
const OllamaSetup: React.FC<OllamaSetupProps> = ({ running, onInstalled }) => {
  const [progress, setProgress] = useState<{ loaded: number; total: number } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const download = useRef<AbortController | null>(null);

  useEffect(() => () => download.current?.abort(), []);

  const start = async () => {
    const mine = new AbortController();
    download.current = mine;
    setProblem(null);
    setProgress({ loaded: 0, total: 0 });
    try {
      await downloadOllamaModel(MODEL, (loaded, total) => setProgress({ loaded, total }), mine.signal);
      onInstalled(MODEL);
    } catch (error) {
      if (mine.signal.aborted) return;
      console.error('Could not download the model:', error);
      setProblem('The download stopped. Check your internet connection and free disk space. Trying again continues where it stopped.');
    } finally {
      if (!mine.signal.aborted) setProgress(null);
    }
  };

  const cancel = () => {
    download.current?.abort();
    setProgress(null);
  };

  if (!running) {
    return (
      <ol className="list-decimal pl-4 space-y-1 text-xs text-gray-600">
        <li>
          <a href="https://ollama.com/download" target="_blank" rel="noreferrer" className="text-blue-600 hover:underline font-semibold">
            Install Ollama
          </a>
          , a free program that runs the AI on your computer.
        </li>
        <li>Start it, then press Refresh.</li>
      </ol>
    );
  }

  return (
    <div className="space-y-2 text-xs text-gray-600">
      {progress ? (
        <>
          <div className="flex justify-between items-center">
            <span role="status">
              {progress.total ? `Downloading: ${gigabytes(progress.loaded)} of ${gigabytes(progress.total)} GB` : 'Starting...'}
            </span>
            <button type="button" onClick={cancel} className="text-red-700 hover:underline font-semibold">Cancel</button>
          </div>
          <progress aria-label="Model download" className="w-full" value={progress.total ? progress.loaded : undefined} max={progress.total || undefined} />
        </>
      ) : (
        <>
          <p>Ollama is running. It needs an AI model, about 4.7 GB, once. The model works best with 8 GB of memory or more.</p>
          <button type="button" onClick={start} className="bg-black text-white px-4 py-2 rounded-xl font-bold">
            Download {MODEL}
          </button>
        </>
      )}
      {problem && <p role="alert" className="text-red-700 bg-red-50 border border-red-100 rounded-lg p-2">{problem}</p>}
    </div>
  );
};

export default OllamaSetup;
