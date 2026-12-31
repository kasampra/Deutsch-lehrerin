import { invoke, isTauri } from '@tauri-apps/api/core';
import { KeyProvider } from './aiProvider';
import { ProviderType } from '../types';

// The desktop app keeps keys in the system's own store: Keychain on macOS,
// Credential Manager on Windows, Secret Service on Linux. A browser has nothing
// like that, so there a key lasts until the tab closes unless the learner
// chooses to keep it.

const OLD_GEMINI_KEY = 'deutsch_lehrerin_gemini_api_key';
const slot = (provider: KeyProvider) => `deutsch_lehrerin_key_${provider}`;

export const hasSecureStore = () => isTauri();

export async function loadKey(provider: KeyProvider): Promise<string> {
  if (provider === ProviderType.GEMINI) await moveOldGeminiKey();
  if (isTauri()) return (await invoke<string | null>('get_api_key', { provider })) ?? '';
  return sessionStorage.getItem(slot(provider)) ?? localStorage.getItem(slot(provider)) ?? '';
}

export async function saveKey(provider: KeyProvider, key: string, keepInBrowser: boolean): Promise<void> {
  if (isTauri()) {
    await invoke('set_api_key', { provider, key });
    return;
  }
  await deleteKey(provider);
  (keepInBrowser ? localStorage : sessionStorage).setItem(slot(provider), key);
}

export async function deleteKey(provider: KeyProvider): Promise<void> {
  if (isTauri()) {
    await invoke('delete_api_key', { provider });
    return;
  }
  sessionStorage.removeItem(slot(provider));
  localStorage.removeItem(slot(provider));
}

/** Versions up to 0.2 kept the Gemini key in browser storage, on the desktop too. */
async function moveOldGeminiKey(): Promise<void> {
  const old = localStorage.getItem(OLD_GEMINI_KEY);
  if (old) await saveKey(ProviderType.GEMINI, old, true);
  localStorage.removeItem(OLD_GEMINI_KEY);
}
