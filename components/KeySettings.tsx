import React, { useState } from 'react';
import { AIError, explainProblem, KeyProvider, listModels, PROVIDER_NAMES } from '../services/aiProvider';
import { deleteKey, hasSecureStore, saveKey } from '../services/keyStore';
import { ProviderType } from '../types';

interface KeySettingsProps {
  provider: KeyProvider;
  apiKey: string;
  onChange: (key: string) => void;
}

const KEY_PAGES: Record<KeyProvider, string> = {
  [ProviderType.ANTHROPIC]: 'https://platform.claude.com/settings/keys',
  [ProviderType.OPENAI]: 'https://platform.openai.com/api-keys',
  [ProviderType.GEMINI]: 'https://aistudio.google.com/apikey',
};

const COMPANY: Record<KeyProvider, string> = {
  [ProviderType.ANTHROPIC]: 'Anthropic',
  [ProviderType.OPENAI]: 'OpenAI',
  [ProviderType.GEMINI]: 'Google',
};

const KeySettings: React.FC<KeySettingsProps> = ({ provider, apiKey, onChange }) => {
  const [draft, setDraft] = useState('');
  const [keep, setKeep] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const name = PROVIDER_NAMES[provider];
  const secure = hasSecureStore();

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const key = draft.trim();
    setBusy(true);
    setProblem(null);
    try {
      await listModels(provider, key);
    } catch (error) {
      // Google answers 400 to a wrong key
      const rejected = error instanceof AIError && error.status === 400;
      setProblem(rejected ? `${name} did not accept this key.` : explainProblem(provider, '', error));
      setBusy(false);
      return;
    }
    try {
      await saveKey(provider, key, keep);
      setDraft('');
      onChange(key);
    } catch (error) {
      console.error('Could not store the key:', error);
      setProblem('The key works, but your computer\'s password store refused to save it.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setProblem(null);
    try {
      await deleteKey(provider);
      onChange('');
    } catch (error) {
      console.error('Could not remove the key:', error);
      setProblem('The key could not be removed from your computer\'s password store.');
    }
  };

  return (
    <div className="space-y-2 text-xs text-gray-600">
      {apiKey ? (
        <div className="flex justify-between items-center">
          <p className="font-semibold text-green-700">✓ Your {name} key is ready</p>
          <button type="button" onClick={remove} className="text-red-700 hover:underline font-semibold">
            Remove key
          </button>
        </div>
      ) : (
        <form onSubmit={save} className="space-y-2">
          <div className="flex justify-between items-center">
            <label htmlFor="api-key" className="font-bold text-gray-500 uppercase tracking-wider">{name} API key</label>
            <a href={KEY_PAGES[provider]} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline font-semibold">
              Get a key
            </a>
          </div>
          <div className="flex gap-2">
            <input
              id="api-key"
              type="password"
              autoComplete="off"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="flex-1 min-w-0 px-3 py-2 text-sm bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-black font-mono"
            />
            <button
              type="submit"
              disabled={busy || !draft.trim()}
              className="bg-black text-white px-4 py-2 rounded-xl font-bold disabled:opacity-40"
            >
              {busy ? 'Checking...' : 'Save'}
            </button>
          </div>
          {!secure && (
            <label className="flex items-start gap-2">
              <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} className="mt-0.5" />
              <span>Keep it in this browser, unencrypted. Otherwise it is forgotten when you close the tab.</span>
            </label>
          )}
          {provider === ProviderType.ANTHROPIC && (
            <p>You need an API key. A Claude Pro or Max plan does not work here.</p>
          )}
        </form>
      )}
      {problem && (
        <p role="alert" className="text-red-700 bg-red-50 border border-red-100 rounded-lg p-2">{problem}</p>
      )}
      <p>
        {secure ? 'Your key is kept in your computer\'s own password store. ' : ''}
        What you say and the letters you paste go to {COMPANY[provider]}, which charges your account.
      </p>
    </div>
  );
};

export default KeySettings;
