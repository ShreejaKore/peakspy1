import React, { useState } from 'react';
import { Mic, VolumeX, X } from 'lucide-react';
import { adaptiveApi, speakText, stopSpeaking, startBrowserSpeechRecognition } from '../api';
import HamsterMascot from './HamsterMascot';

const BUDDY_GREETINGS = {
  en: "Hi! I'm your FLUENT guide. Ask me anything about this website, your lessons, or your timetable!",
  kn: 'ನಮಸ್ಕಾರ! ನಾನು ನಿಮ್ಮ FLUENT ಗೆಳೆಯ. ವೇಳಾಪಟ್ಟಿ ಅಥವಾ ಪಾಠಗಳ ಬಗ್ಗೆ ಏನಾದರೂ ಕೇಳಿ!',
  hi: 'नमस्ते! मैं आपका FLUENT दोस्त हूँ। वेबसाइट, पाठ या समय-सारणी के बारे में कुछ भी पूछें!',
  ta: 'வணக்கம்! நான் உங்கள் FLUENT நண்பன். பாடங்கள் அல்லது அட்டவணை பற்றி கேளுங்கள்!',
  te: 'నమస్తే! నేను మీ FLUENT స్నేహితుడిని. పాఠాలు లేదా టైమ్‌టేబుల్ గురించి అడగండి!',
  mr: 'नमस्कार! मी तुमचा FLUENT मित्र आहे. धडे किंवा वेळापत्रकाबद्दल काहीही विचारा!',
};

export default function FloatingVoiceBuddy({ profileId, language, onAction }) {
  const [open, setOpen] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [autoListen, setAutoListen] = useState(true);
  const [messages, setMessages] = useState([]);
  const [textInput, setTextInput] = useState('');
  const [thinking, setThinking] = useState(false);

  const sendTextMessage = async (e) => {
    e?.preventDefault();
    const q = textInput.trim();
    if (!q) return;
    setTextInput('');
    setMessages((prev) => [...prev.slice(-6), { role: 'user', text: q }]);
    setThinking(true);
    try {
      const res = await adaptiveApi.mascotChat({
        profile_id: profileId,
        message: q,
        language,
        mode: 'global_chat',
      });
      setMessages((prev) => [...prev.slice(-6), { role: 'buddy', text: res.reply }]);
      if (res.action && res.action !== 'none' && onAction) {
        onAction(res.action, res.action_payload);
      }
      setThinking(false);
      setSpeaking(true);
      await speakText(res.reply, res.language || language);
      setSpeaking(false);
    } catch {
      setThinking(false);
    }
  };

  const listenOnce = () => {
    stopSpeaking(); // Single-stream audio lock: stop TTS before opening mic
    setListening(true);
    startBrowserSpeechRecognition(
      language,
      async (transcript) => {
        setListening(false);
        if (!transcript?.trim()) return;
        setMessages((prev) => [...prev.slice(-4), { role: 'user', text: transcript }]);
        try {
          const res = await adaptiveApi.mascotChat({
            profile_id: profileId,
            question: transcript,
            language,
          });
          setMessages((prev) => [...prev.slice(-4), { role: 'buddy', text: res.reply }]);
          if (res.action && onAction) {
            onAction(res.action, res.action_payload);
          }
          setSpeaking(true);
          await speakText(res.reply, res.language || language);
          setSpeaking(false);
          if (autoListen && open) {
            listenOnce();
          }
        } catch {
          setSpeaking(false);
        }
      },
      () => setListening(false)
    );
  };

  const handleOpen = async () => {
    setOpen(true);
    const greet = BUDDY_GREETINGS[language] || BUDDY_GREETINGS.en;
    setMessages([{ role: 'buddy', text: greet }]);
    setSpeaking(true);
    await speakText(greet, language);
    setSpeaking(false);
    if (autoListen) {
      listenOnce();
    }
  };

  if (!open) {
    return (
      <button
        onClick={handleOpen}
        className="no-print fixed bottom-6 right-6 z-40 flex items-center gap-2.5 rounded-full border-2 border-emerald-200 bg-white py-2 pl-2 pr-4 shadow-xl transition hover:scale-105 active:scale-95"
        title="Talk to FLUENT Buddy"
      >
        <HamsterMascot size={46} state="idle" language={language} />
        <span className="text-xs font-black text-emerald-900">Talk to Buddy</span>
      </button>
    );
  }

  return (
    <div className="no-print fixed bottom-6 right-6 z-40 w-80 rounded-3xl border border-emerald-200 bg-white p-4 shadow-2xl">
      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
        <div className="flex items-center gap-2">
          <HamsterMascot size={44} state={listening ? 'listening' : speaking ? 'speaking' : 'idle'} language={language} />
          <div>
            <p className="text-sm font-black text-slate-900">FLUENT Voice Buddy</p>
            <p className="text-[11px] font-bold text-emerald-700">{listening ? 'Listening...' : speaking ? 'Speaking...' : 'Ready'}</p>
          </div>
        </div>
        <button
          onClick={() => {
            stopSpeaking();
            setOpen(false);
          }}
          className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="my-3 max-h-44 space-y-2 overflow-y-auto text-xs">
        {messages.map((m, i) => (
          <div
            key={i}
            className={`rounded-2xl px-3 py-2 font-semibold ${
              m.role === 'user' ? 'ml-6 bg-emerald-50 text-emerald-950' : 'mr-6 bg-amber-50 text-slate-800'
            }`}
          >
            {m.role === 'user' ? `You: ${m.text}` : m.text}
          </div>
        ))}
        {thinking && <p className="text-[11px] font-bold text-slate-400 italic">Thinking...</p>}
      </div>

      <form onSubmit={sendTextMessage} className="mb-2 flex gap-1.5">
        <input
          type="text"
          value={textInput}
          onChange={(e) => setTextInput(e.target.value)}
          placeholder="Type or tap Speak..."
          className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold focus:border-emerald-400 focus:outline-none"
        />
        <button type="submit" className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700">
          Send
        </button>
      </form>

      <div className="flex items-center justify-between gap-2">
        <button
          onClick={listenOnce}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-extrabold text-white ${
            listening ? 'animate-pulse bg-rose-600' : 'bg-emerald-600 hover:bg-emerald-700'
          }`}
        >
          <Mic className="h-4 w-4" /> {listening ? 'Listening...' : 'Speak'}
        </button>
        <button
          onClick={() => {
            stopSpeaking();
            setSpeaking(false);
          }}
          className="rounded-2xl border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-100"
          title="Stop Speaking"
        >
          <VolumeX className="h-4 w-4" />
        </button>
      </div>

      <label className="mt-2.5 flex items-center justify-between text-[11px] font-bold text-slate-500 cursor-pointer">
        <span>Auto-Listen After Reply</span>
        <input type="checkbox" checked={autoListen} onChange={(e) => setAutoListen(e.target.checked)} className="accent-emerald-600" />
      </label>
    </div>
  );
}
