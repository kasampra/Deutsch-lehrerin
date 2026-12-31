import React, { useState } from 'react';
import { browserCanHear, cancelInstall, getHearing, Hearing, installModel, microphoneAvailable, removeModels } from '../services/localSpeech';
import { SPEECH_MODELS, SpeechModel } from '../services/speechModels';

interface HearingSettingsProps {
  /** Lessons pick up the change. */
  onChange: () => void;
}

const ABOUT: Record<SpeechModel, string> = {
  small: 'Recommended. Mishears fewer words, but takes longer.',
  base: 'Answers sooner. Mishears more words.'
};

const megabytes = (bytes: number) => Math.round(bytes / 1_000_000);

const HearingSettings: React.FC<HearingSettingsProps> = ({ onChange }) => {
  const [hearing, setHearing] = useState<Hearing | null>(getHearing);
  const [installing, setInstalling] = useState<SpeechModel | null>(null);
  const [progress, setProgress] = useState<{ loaded: number; total: number } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const changed = () => {
    setHearing(getHearing());
    onChange();
  };

  const install = async (model: SpeechModel) => {
    setInstalling(model);
    setProgress(null);
    setProblem(null);
    try {
      await installModel(model, (loaded, total) => setProgress({ loaded, total }));
      changed();
    } catch (error: any) {
      if (error?.message !== 'cancelled') {
        console.error('Could not install the speech model:', error);
        setProblem('The download did not finish. Check your internet connection and free disk space, then try again.');
      }
    } finally {
      setInstalling(null);
    }
  };

  const remove = async () => {
    try {
      await removeModels();
    } catch (error) {
      console.error('Could not remove the speech model:', error);
      setProblem('The download could not be removed.');
    }
    changed();
  };

  const loaded = progress && progress.total > 0 ? progress : null;

  if (!microphoneAvailable()) {
    return <p className="text-xs text-orange-700">This window cannot use the microphone. For spoken lessons, open the app in Chrome or Edge.</p>;
  }

  return (
    <section aria-labelledby="hearing-title" className="space-y-3 text-xs text-gray-600">
      <h2 id="hearing-title" className="text-sm font-bold text-gray-900 uppercase tracking-widest">Listening</h2>

      <p>
        {hearing === 'browser' && 'Your browser turns your voice into text. Most browsers send the audio to an online service for that.'}
        {hearing === null && 'The app cannot hear you yet. Download a speech model once, and it works without internet.'}
        {hearing && hearing !== 'browser' && 'Your voice is turned into text on this computer. It works without internet.'}
      </p>

      {installing ? (
        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <span role="status">
              {loaded && loaded.loaded < loaded.total
                ? `Downloading: ${megabytes(loaded.loaded)} of ${megabytes(loaded.total)} MB`
                : 'Getting ready...'}
            </span>
            <button type="button" onClick={cancelInstall} className="text-red-700 hover:underline font-semibold">Cancel</button>
          </div>
          <progress aria-label="Download" className="w-full" value={loaded?.loaded} max={loaded?.total} />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {(Object.keys(SPEECH_MODELS) as SpeechModel[]).map((model) => (
            <button
              key={model}
              type="button"
              aria-pressed={hearing === model}
              disabled={hearing === model}
              onClick={() => install(model)}
              className={`p-3 rounded-2xl border-2 text-left ${hearing === model ? 'border-black bg-gray-50' : 'border-gray-100 hover:border-gray-200 bg-white'}`}
            >
              <span className="block font-bold text-sm text-gray-900">{SPEECH_MODELS[model].label}</span>
              <span className="block">{ABOUT[model]}</span>
              <span className="block mt-1 font-semibold">
                {hearing === model ? '✓ On this computer' : `Download ${SPEECH_MODELS[model].size}`}
              </span>
            </button>
          ))}
        </div>
      )}

      {hearing && hearing !== 'browser' && !installing && (
        <button type="button" onClick={remove} className="text-red-700 hover:underline font-semibold">
          {browserCanHear() ? 'Remove the download and use the browser\'s service' : 'Remove the download'}
        </button>
      )}
      {problem && <p role="alert" className="text-red-700 bg-red-50 border border-red-100 rounded-lg p-2">{problem}</p>}
    </section>
  );
};

export default HearingSettings;
