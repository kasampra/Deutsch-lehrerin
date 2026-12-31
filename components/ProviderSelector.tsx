import React, { useEffect, useState } from 'react';
import { ProviderType } from '../types';
import { listModels, needsKey, PROVIDER_NAMES } from '../services/aiProvider';
import KeySettings from './KeySettings';
import OllamaSetup from './OllamaSetup';

interface ProviderSelectorProps {
  selected: ProviderType;
  onSelect: (provider: ProviderType) => void;
  apiKey: string;
  onKeyChange: (provider: ProviderType, key: string) => void;
  model: string;
  onModelChange: (provider: ProviderType, model: string) => void;
}

const CHOICES = [
  { id: ProviderType.ANTHROPIC, icon: '✳️', description: 'Online, needs your key' },
  { id: ProviderType.OPENAI, icon: '🌐', description: 'Online, needs your key' },
  { id: ProviderType.GEMINI, icon: '☁️', description: 'Online, needs your key' },
  { id: ProviderType.OLLAMA, icon: '🦙', description: 'Runs on your computer' },
  { id: ProviderType.LM_STUDIO, icon: '💻', description: 'Runs on your computer' },
];

const FIELD =
  'w-full px-3 py-2 text-sm bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-black';

const ProviderSelector: React.FC<ProviderSelectorProps> = ({
  selected,
  onSelect,
  apiKey,
  onKeyChange,
  model,
  onModelChange,
}) => {
  const [models, setModels] = useState<string[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed' | 'idle'>('idle');
  const [attempt, setAttempt] = useState(0);
  const name = PROVIDER_NAMES[selected];

  useEffect(() => {
    setModels([]);
    if (needsKey(selected) && !apiKey) {
      setStatus('idle');
      return;
    }
    let current = true;
    setStatus('loading');
    listModels(selected, apiKey)
      .then((list) => {
        if (!current) return;
        setModels(list);
        setStatus('ready');
        // A local server only has what the learner installed
        if (!needsKey(selected) && list.length > 0 && !list.includes(model)) onModelChange(selected, list[0]);
      })
      .catch((error) => {
        console.error('Failed to load models:', error);
        if (current) setStatus('failed');
      });
    return () => { current = false; };
  }, [selected, apiKey, attempt]);

  const options = models.includes(model) || !model ? models : [model, ...models];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {CHOICES.map((choice) => (
          <button
            key={choice.id}
            type="button"
            aria-pressed={selected === choice.id}
            onClick={() => onSelect(choice.id)}
            className={`flex flex-col items-center p-4 rounded-2xl border-2 transition-all ${
              selected === choice.id ? 'border-black bg-gray-50' : 'border-gray-100 hover:border-gray-200 bg-white'
            }`}
          >
            <span className="text-2xl mb-1">{choice.icon}</span>
            <span className="font-bold text-sm">{PROVIDER_NAMES[choice.id]}</span>
            <span className="text-[10px] text-gray-500 text-center mt-1">{choice.description}</span>
          </button>
        ))}
      </div>

      <div className="bg-gray-50/50 rounded-2xl p-4 border border-gray-100/80 space-y-4">
        {needsKey(selected) && (
          <KeySettings key={selected} provider={selected} apiKey={apiKey} onChange={(key) => onKeyChange(selected, key)} />
        )}

        {/* Gemini lessons use one fixed voice model */}
        {selected !== ProviderType.GEMINI && status !== 'idle' && (
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <label htmlFor="ai-model" className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                {name} model
              </label>
              <button
                type="button"
                onClick={() => setAttempt((n) => n + 1)}
                disabled={status === 'loading'}
                className="text-xs text-blue-600 hover:underline font-semibold"
              >
                {status === 'loading' ? 'Loading...' : 'Refresh'}
              </button>
            </div>
            {options.length > 1 || status === 'ready' && models.length > 0 ? (
              <select id="ai-model" value={model} onChange={(e) => onModelChange(selected, e.target.value)} className={FIELD}>
                {options.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            ) : (
              <input
                id="ai-model"
                type="text"
                value={model}
                onChange={(e) => onModelChange(selected, e.target.value)}
                placeholder="Model name"
                className={FIELD}
              />
            )}
            {status === 'failed' && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-100 rounded-lg p-2">
                {needsKey(selected)
                  ? `Could not load the list of models from ${name}. Check your internet connection and your key.`
                  : `Could not reach ${name}. Start it, then press Refresh.`}
              </p>
            )}
            {status === 'ready' && models.length === 0 && selected !== ProviderType.OLLAMA && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-100 rounded-lg p-2">
                {name} is running but has no model yet. Add one, then press Refresh.
              </p>
            )}
            {selected === ProviderType.OLLAMA && (status === 'failed' || (status === 'ready' && models.length === 0)) && (
              <OllamaSetup
                running={status === 'ready'}
                onInstalled={(installed) => {
                  onModelChange(ProviderType.OLLAMA, installed);
                  setAttempt((n) => n + 1);
                }}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ProviderSelector;
