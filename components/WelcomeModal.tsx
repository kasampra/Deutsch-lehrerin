import React, { useState, useEffect } from 'react';
import { getHearing, microphoneAvailable } from '../services/localSpeech';

const WelcomeModal: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [compatibility, setCompatibility] = useState({ stt: false, tts: false });

  useEffect(() => {
    const hasVisited = localStorage.getItem('deutsch_lehrerin_visited');
    if (!hasVisited) {
      setIsOpen(true);
    }

    setCompatibility({
      stt: microphoneAvailable() && !!getHearing(),
      tts: !!window.speechSynthesis
    });
  }, []);

  const close = () => {
    localStorage.setItem('deutsch_lehrerin_visited', 'true');
    setIsOpen(false);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-md z-[100] flex items-center justify-center p-4">
      <div className="bg-white rounded-[2rem] shadow-2xl max-w-xl w-full max-h-full overflow-y-auto animate-in fade-in zoom-in duration-300">
        <div className="p-8 md:p-12 text-center">
          <div className="w-20 h-20 bg-red-50 rounded-3xl flex items-center justify-center mx-auto mb-6">
            <span className="text-4xl">🛡️</span>
          </div>
          
          <h2 className="text-3xl font-black text-gray-900 mb-4 tracking-tight">
            Willkommen!
          </h2>
          
          <p className="text-gray-600 mb-8 leading-relaxed">
            Practise German with an AI teacher. Your lessons, flashcards and progress are stored on this device.
          </p>

          <div className="space-y-4 mb-10 text-left">
            <div className="flex items-start space-x-4">
              <div className="bg-black text-white w-6 h-6 rounded-full flex items-center justify-center text-xs flex-shrink-0 mt-1">1</div>
              <p className="text-sm text-gray-700"><strong>Choose your AI.</strong> Ollama or LM Studio runs on your computer. Claude, OpenAI and Gemini run online with your own key.</p>
            </div>
            <div className="flex items-start space-x-4">
              <div className="bg-black text-white w-6 h-6 rounded-full flex items-center justify-center text-xs flex-shrink-0 mt-1">2</div>
              <p className="text-sm text-gray-700"><strong>Pick a situation,</strong> such as the Bürgeramt or a job interview.</p>
            </div>
            <div className="flex items-start space-x-4">
              <div className="bg-black text-white w-6 h-6 rounded-full flex items-center justify-center text-xs flex-shrink-0 mt-1">3</div>
              <p className="text-sm text-gray-700"><strong>Start speaking.</strong> Your mistakes become flashcards.</p>
            </div>
          </div>

          <p className="mb-8 p-4 bg-gray-50 border border-gray-100 rounded-2xl text-left text-xs text-gray-600">
            <strong>Your voice:</strong> most browsers send it to an online service to turn it into text, even with Ollama or LM Studio. To keep it on your computer, choose a download under "Listening". Lessons with Gemini always send your voice to Google.
          </p>

          {(!compatibility.stt || !compatibility.tts) && (
            <div className="mb-8 p-4 bg-orange-50 border border-orange-100 rounded-2xl text-left">
              <p className="text-xs font-bold text-orange-800 uppercase mb-1">⚠️ System Warning</p>
              <p className="text-xs text-orange-700">
                {!microphoneAvailable()
                  ? 'This window cannot use the microphone. For spoken lessons, open the app in Chrome or Edge. '
                  : !compatibility.stt && 'The app cannot hear you yet. Choose a download under "Listening" on the next screen. '}
                {!compatibility.tts && 'The app cannot speak here, so you read the teacher\'s answers. To hear them, open it in Chrome or Edge.'}
              </p>
            </div>
          )}

          <button 
            onClick={close}
            className="w-full bg-black text-white py-4 rounded-2xl font-bold hover:bg-gray-800 transition-all active:scale-95 shadow-xl"
          >
            Let's Get Started
          </button>
        </div>
      </div>
    </div>
  );
};

export default WelcomeModal;
