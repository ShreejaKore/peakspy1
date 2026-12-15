import React, { useState } from 'react';
import { Volume2, Mic, HelpCircle, Sparkles, X, Bell } from 'lucide-react';
import { mascotApi, speakText, stopSpeaking, startBrowserSpeechRecognition } from '../api';
import { t } from '../i18n/translations';
import FluentMascot from './FluentMascot';

const EMOTION_EMOJI = {
  friendly: '🦉',
  encouraging: '🌟',
  celebrating: '🎉',
  patient: '💛',
  thoughtful: '🤔',
};

export default function VoiceMascot({
  language,
  screenId,
  ageCohort,
  contextTag,
  speechText,
  emotion = 'friendly',
  onVoiceTranscript,
}) {
  const [minimized, setMinimized] = useState(false);
  const [listening, setListening] = useState(false);
  const [helpLoading, setHelpLoading] = useState(false);
  const [localMessage, setLocalMessage] = useState('');
  const [doubtOpen, setDoubtOpen] = useState(false);

  const handleDoubtBell = async () => {
    stopSpeaking();
    const prompt = 'I paused for you—what doubt can I help with?';
    setDoubtOpen(true);
    setLocalMessage(prompt);
    await speakText(prompt, language);
  };

  const handleDoubtChip = async (chipText) => {
    setDoubtOpen(false);
    const reply = `Sure! Let me ${chipText.toLowerCase()} for you: ${speechText || displayText}`;
    setLocalMessage(reply);
    await speakText(reply, language);
  };

  const displayText =
    localMessage ||
    speechText ||
    'Namaste! Tap the Speaker button anytime to hear instructions in your language.';

  const handleSpeak = async () => {
    await speakText(displayText, language);
  };

  const handleScreenHelp = async () => {
    setHelpLoading(true);
    try {
      const res = await mascotApi.getScreenHelp({
        screen_id: screenId,
        language,
        age_cohort: ageCohort || null,
        context_tag: contextTag || null,
      });
      setLocalMessage(res.speech_text);
      await speakText(res.speech_text, language);
    } catch {
      await speakText(displayText, language);
    } finally {
      setHelpLoading(false);
    }
  };

  const handleListen = () => {
    setListening(true);
    startBrowserSpeechRecognition(
      language,
      (transcript, confidence) => {
        setListening(false);
        setLocalMessage(`Heard: "${transcript}"`);
        onVoiceTranscript?.(transcript, confidence);
      },
      (errMsg) => {
        setListening(false);
        setLocalMessage(errMsg);
      }
    );
  };

  if (minimized) {
    return (
      <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 no-print">
        <button
          onClick={handleScreenHelp}
          className="flex h-14 items-center gap-2 rounded-full bg-amber-500 px-5 text-base font-bold text-slate-950 shadow-lg hover:bg-amber-400 active:scale-95 transition"
          aria-label="Audio Help"
        >
          <Volume2 className="h-6 w-6" />
          <span>Help</span>
        </button>
        <button
          onClick={() => setMinimized(false)}
          className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-teal-700 bg-white text-3xl shadow-lg hover:bg-teal-50"
          aria-label="Open Voice Mascot"
        >
          {EMOTION_EMOJI[emotion] || '🦉'}
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 w-[min(92vw,370px)] rounded-3xl border-2 border-teal-700 bg-white p-4 shadow-2xl no-print">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-teal-700 text-3xl shadow-sm">
            {EMOTION_EMOJI[emotion] || '🦉'}
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-base font-extrabold text-teal-900">Vidya Mitra</span>
              <Sparkles className="h-4 w-4 text-amber-500" />
            </div>
            <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">
              Voice Companion
            </p>
          </div>
        </div>
        <button
          onClick={() => setMinimized(true)}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200"
          aria-label="Minimize Mascot"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-base font-medium leading-snug text-slate-900">
        {displayText}
      </div>

      <div className="mt-3 grid grid-cols-4 gap-2">
        <button
          onClick={handleSpeak}
          className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-2xl bg-teal-700 px-2 py-2 text-xs font-bold text-white hover:bg-teal-800 active:scale-95 transition"
        >
          <Volume2 className="h-5 w-5" />
          <span>{t(language, 'listen')}</span>
        </button>

        <button
          onClick={handleListen}
          disabled={listening}
          className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-2xl px-2 py-2 text-xs font-bold text-white active:scale-95 transition ${
            listening
              ? 'animate-pulse bg-rose-600'
              : 'bg-emerald-600 hover:bg-emerald-700'
          }`}
        >
          <Mic className="h-5 w-5" />
          <span>{listening ? t(language, 'listening') : t(language, 'speakToMascot')}</span>
        </button>

        <button
          onClick={handleDoubtBell}
          className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-2xl bg-rose-500 px-2 py-2 text-xs font-bold text-white hover:bg-rose-600 active:scale-95 transition"
          title="Pause mascot and ask a doubt"
        >
          <Bell className="h-5 w-5" />
          <span>{t(language, 'doubtBell')}</span>
        </button>

        <button
          onClick={handleScreenHelp}
          disabled={helpLoading}
          className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-2xl bg-amber-300 px-2 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 active:scale-95 transition"
        >
          <HelpCircle className="h-5 w-5" />
          <span>{helpLoading ? '...' : t(language, 'screenHelp')}</span>
        </button>
      </div>

      {doubtOpen && (
        <div className="mt-3 rounded-2xl border border-rose-200 bg-rose-50 p-3">
          <p className="text-xs font-bold text-rose-900">Quick Doubt Options (or tap Speak):</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {['Explain simply', 'Repeat slowly', 'Give an example'].map((chip) => (
              <button
                key={chip}
                onClick={() => handleDoubtChip(chip)}
                className="rounded-xl bg-white px-2.5 py-1.5 text-xs font-bold text-rose-800 border border-rose-200 hover:bg-rose-100"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
