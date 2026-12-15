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
let activeTtsController = null;
let activeRecognition = null;
let globalRunId = 0;
let isMuted = false;

export function setMuted(muted) {
  isMuted = Boolean(muted);
  if (isMuted) cancelAllVoice();
}

export function stopListening() {
  if (activeRecognition) {
    try {
      activeRecognition.onresult = null;
      activeRecognition.onend = null;
      activeRecognition.onerror = null;
      activeRecognition.abort();
    } catch {
      // ignore
    }
    activeRecognition = null;
  }
}

export function cancelAllVoice() {
  globalRunId += 1;
  stopListening();

  if (activeTtsController) {
    try {
      activeTtsController.abort();
    } catch {
      // ignore
    }
    activeTtsController = null;
  }

  if (activeAudio) {
    try {
      activeAudio.onended = null;
      activeAudio.onerror = null;
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudio = null;
  }
  if (activeAudioUrl) {
    try {
      URL.revokeObjectURL(activeAudioUrl);
    } catch {
      // ignore
    }
    activeAudioUrl = null;
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
  return globalRunId;
}

export const stopAll = cancelAllVoice;
export const stopSpeaking = cancelAllVoice;

export const getCurrentRunId = () => globalRunId;

export function speakOnce(text, language = null, runId = null, getCurrentRunIdArg = null) {
  const activeLang = language || (typeof localStorage !== 'undefined' && localStorage.getItem('fluent_lang')) || 'en';
  const cleanText = String(text || '').trim();
  const isValid = () => {
    const getter = getCurrentRunIdArg || getCurrentRunId;
    if (runId !== null && getter() !== runId) return false;
    return true;
  };

  if (!cleanText || isMuted || !isValid()) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(hardTimer);
      if (activeAudioUrl) {
        try {
          URL.revokeObjectURL(activeAudioUrl);
        } catch {
          // ignore
        }
        activeAudioUrl = null;
      }
      activeAudio = null;
      setTimeout(resolve, 400);
    };

    const maxMs = Math.min(16000, Math.max(3500, (cleanText.length || 10) * 90));
    const hardTimer = setTimeout(done, maxMs);

    const controller = new AbortController();
    activeTtsController = controller;

    fetch('/api/speech/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: cleanText, language: activeLang }),
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        if (!isValid()) {
          done();
          return;
        }
        const url = URL.createObjectURL(blob);
        activeAudioUrl = url;
        const audio = new Audio(url);
        activeAudio = audio;
        audio.onended = done;
        audio.onerror = done;
        audio.play().catch(done);
      })
      .catch(() => {
        if (!isValid()) {
          done();
          return;
        }
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          try {
            const utt = new SpeechSynthesisUtterance(cleanText);
            window.__fluentUtterance = utt;
            utt.lang = LOCALE_MAP[activeLang] || 'en-IN';
            const voices = window.speechSynthesis.getVoices() || [];
            const match = voices.find((v) => v.lang.toLowerCase().startsWith(activeLang.toLowerCase()));
            if (match) utt.voice = match;
            utt.onend = done;
            utt.onerror = done;
            setTimeout(() => {
              if (isValid()) window.speechSynthesis.speak(utt);
              else done();
            }, 50);
            return;
          } catch {
            // fall through
          }
        }
        done();
      });
  });
}

export function listenOnce(language = 'en', runId = null, getCurrentRunId = null, onInterim = null) {
  stopListening();
  const isValid = () => {
    if (runId !== null && getCurrentRunId && getCurrentRunId() !== runId) return false;
    return true;
  };

  const SR =
    typeof window !== 'undefined' &&
    (window.SpeechRecognition || window.webkitSpeechRecognition);
  if (!SR || !isValid()) {
    return Promise.resolve('');
  }

  return new Promise((resolve) => {
    let settled = false;
    let finalText = '';
    let latestInterimText = '';
    const startedAt = Date.now();

    const finish = (text) => {
      if (settled) return;
      settled = true;
      clearTimeout(hardTimer);
      stopListening();
      resolve((text || '').trim());
    };

    const hardTimer = setTimeout(() => {
      finish((finalText || latestInterimText).trim());
    }, 13000);

    const startAttempt = () => {
      if (settled || !isValid()) {
        finish('');
        return;
      }
      const recognition = new SR();
      activeRecognition = recognition;
      recognition.lang = LOCALE_MAP[language] || 'en-IN';
      recognition.interimResults = true;
      recognition.continuous = false;

      recognition.onresult = (event) => {
        if (!isValid()) {
          finish('');
          return;
        }
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const t = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalText += ` ${t}`;
          } else {
            interim += t;
          }
        }
        if (interim.trim()) {
          latestInterimText = interim.trim();
          if (onInterim) onInterim(latestInterimText);
        }
        if (finalText.trim()) {
          finish(finalText.trim());
        }
      };

      recognition.onerror = () => {
        const captured = (finalText || latestInterimText).trim();
        if (captured || Date.now() - startedAt >= 13000 || !isValid()) {
          finish(captured);
        } else {
          setTimeout(startAttempt, 250);
        }
      };

      recognition.onend = () => {
        const captured = (finalText || latestInterimText).trim();
        if (captured || Date.now() - startedAt >= 13000 || !isValid()) {
          finish(captured);
        } else {
          setTimeout(startAttempt, 250);
        }
      };

      try {
        recognition.start();
      } catch {
        finish((finalText || latestInterimText).trim());
      }
    };

    startAttempt();
  });
}

export async function speak(text, language = 'en', { onEnd } = {}) {
  const myRun = cancelAllVoice();
  await speakOnce(text, language, myRun, () => globalRunId);
  if (onEnd && globalRunId === myRun) onEnd();
}

export const speakText = (text, language = 'en', opts = {}) => speak(text, language, opts);

export function listen(language = 'en', { onInterim, onResult, onEnd } = {}) {
  const myRun = cancelAllVoice();
  listenOnce(language, myRun, () => globalRunId, onInterim).then((txt) => {
    if (globalRunId === myRun && txt && onResult) onResult(txt);
    if (globalRunId === myRun && onEnd) onEnd();
  });
  return activeRecognition;
}

export async function speakThenListen(text, language = 'en', callbacks = {}) {
  const myRun = cancelAllVoice();
  await speakOnce(text, language, myRun, () => globalRunId);
  if (globalRunId !== myRun) return;
  const txt = await listenOnce(language, myRun, () => globalRunId, callbacks.onInterim);
  if (globalRunId === myRun && txt && callbacks.onResult) callbacks.onResult(txt);
  if (globalRunId === myRun && callbacks.onEnd) callbacks.onEnd();
}

export default {
  cancelAllVoice,
  speakOnce,
  listenOnce,
  speak,
  speakText,
  stopSpeaking,
  listen,
  speakThenListen,
  stopListening,
  stopAll,
  setMuted,
};
