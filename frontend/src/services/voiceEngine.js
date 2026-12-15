const LOCALE_MAP = {
  en: 'en-IN',
  kn: 'kn-IN',
  hi: 'hi-IN',
  ta: 'ta-IN',
  te: 'te-IN',
  mr: 'mr-IN',
};

let activeAudio = null;
let activeAudioUrl = null;
let activeRecognition = null;
let isSpeaking = false;
let isListening = false;
let isMuted = false;

export function setMuted(muted) {
  isMuted = Boolean(muted);
  if (isMuted) stopAll();
}

export function getState() {
  return { isSpeaking, isListening, isMuted };
}

export function stopAll() {
  if (activeRecognition) {
    try {
      activeRecognition.onresult = null;
      activeRecognition.onend = null;
      activeRecognition.onerror = null;
      activeRecognition.abort();
    } catch {
      // ignore abort errors
    }
    activeRecognition = null;
  }
  isListening = false;

  if (activeAudio) {
    try {
      activeAudio.onended = null;
      activeAudio.onerror = null;
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // ignore audio stop errors
    }
    activeAudio = null;
  }
  if (activeAudioUrl) {
    try {
      URL.revokeObjectURL(activeAudioUrl);
    } catch {
      // ignore revoke errors
    }
    activeAudioUrl = null;
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore speechSynthesis cancel errors
    }
  }
  isSpeaking = false;
}

export async function speak(text, lang = 'en', { onEnd } = {}) {
  const cleanText = String(text || '').trim();
  stopAll();
  if (!cleanText || isMuted) {
    if (onEnd) onEnd();
    return;
  }

  isSpeaking = true;
  const finish = () => {
    isSpeaking = false;
    if (activeAudioUrl) {
      try {
        URL.revokeObjectURL(activeAudioUrl);
      } catch {
        // ignore
      }
      activeAudioUrl = null;
    }
    activeAudio = null;
    if (onEnd) onEnd();
  };

  try {
    const res = await fetch('/api/speech/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: cleanText, language: lang }),
    });
    if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
    const blob = await res.blob();
    if (!blob || blob.size < 100) throw new Error('Empty TTS audio');

    const url = URL.createObjectURL(blob);
    activeAudioUrl = url;
    const audio = new Audio(url);
    activeAudio = audio;
    audio.onended = finish;
    audio.onerror = finish;
    await audio.play();
  } catch {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const utt = new SpeechSynthesisUtterance(cleanText);
        utt.lang = LOCALE_MAP[lang] || 'en-IN';
        utt.onend = finish;
        utt.onerror = finish;
        window.speechSynthesis.speak(utt);
        return;
      } catch {
        // fall through
      }
    }
    finish();
  }
}

export function listen(lang = 'en', { onInterim, onResult, onEnd } = {}) {
  stopAll();
  const SR =
    typeof window !== 'undefined' &&
    (window.SpeechRecognition || window.webkitSpeechRecognition);
  if (!SR) {
    if (onEnd) onEnd();
    return null;
  }

  const recognition = new SR();
  activeRecognition = recognition;
  isListening = true;
  recognition.lang = LOCALE_MAP[lang] || 'en-IN';
  recognition.interimResults = true;
  recognition.continuous = false;

  let finalTranscript = '';

  recognition.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const t = event.results[i][0]?.transcript || '';
      if (event.results[i].isFinal) {
        finalTranscript += ` ${t}`;
      } else {
        interim += t;
      }
    }
    if (onInterim && interim.trim()) onInterim(interim.trim());
    if (finalTranscript.trim() && onResult) {
      const doneText = finalTranscript.trim();
      finalTranscript = '';
      onResult(doneText);
    }
  };

  recognition.onerror = () => {
    isListening = false;
    activeRecognition = null;
    if (onEnd) onEnd();
  };

  recognition.onend = () => {
    isListening = false;
    activeRecognition = null;
    if (onEnd) onEnd();
  };

  try {
    recognition.start();
  } catch {
    isListening = false;
    activeRecognition = null;
    if (onEnd) onEnd();
  }

  return recognition;
}

export default {
  speak,
  listen,
  stopAll,
  setMuted,
  getState,
};
