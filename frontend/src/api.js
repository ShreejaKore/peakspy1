const JSON_HEADERS = { 'Content-Type': 'application/json' };
const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '');

async function request(url, options = {}) {
  const fullUrl = url.startsWith('http') ? url : `${API_BASE}${url}`;
  const res = await fetch(fullUrl, options);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Request failed: ${res.status}`);
  }
  return res.json();
}

export const LANG_LABELS = {
  en: { name: 'English', bcp47: 'en-IN' },
  kn: { name: 'ಕನ್ನಡ', bcp47: 'kn-IN' },
  hi: { name: 'हिन्दी', bcp47: 'hi-IN' },
  ta: { name: 'தமிழ்', bcp47: 'ta-IN' },
  te: { name: 'తెలుగు', bcp47: 'te-IN' },
  mr: { name: 'मराठी', bcp47: 'mr-IN' },
};

let currentAudio = null;
let currentAudioUrl = null;
let currentTtsController = null;
let speechRunId = 0;
let audioCtx = null;
let analyserNode = null;
let freqData = null;

export function getAudioAmplitude() {
  if (analyserNode && freqData && currentAudio && !currentAudio.paused) {
    analyserNode.getByteFrequencyData(freqData);
    let sum = 0;
    for (let i = 0; i < 24; i++) sum += freqData[i];
    return Math.min(1, sum / (24 * 140));
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.speaking) {
    return 0.35 + 0.35 * Math.abs(Math.sin(performance.now() * 0.014));
  }
  return 0;
}

// Real 6-language TTS playback via POST /api/speech/tts (audio/mpeg) with strict single-stream token lock
export async function speakText(text, language = 'en') {
  if (!text) return null;
  stopSpeaking();
  const myRunId = speechRunId;
  const controller = new AbortController();
  currentTtsController = controller;

  // 1. Fetch real audio/mpeg from backend TTS
  try {
    const res = await fetch('/api/speech/tts', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ text, language }),
      signal: controller.signal,
    });
    if (myRunId !== speechRunId) return null;
    if (res.ok) {
      const blob = await res.blob();
      if (myRunId !== speechRunId) return null;
      if (blob.size > 100 && typeof Audio !== 'undefined') {
        const url = URL.createObjectURL(blob);
        currentAudioUrl = url;
        await new Promise((resolve) => {
          if (myRunId !== speechRunId) {
            URL.revokeObjectURL(url);
            resolve();
            return;
          }
          const audio = new Audio(url);
          currentAudio = audio;
          try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (Ctx) {
              if (!audioCtx) audioCtx = new Ctx();
              if (audioCtx.state === 'suspended') audioCtx.resume();
              const src = audioCtx.createMediaElementSource(audio);
              analyserNode = audioCtx.createAnalyser();
              analyserNode.fftSize = 256;
              freqData = new Uint8Array(analyserNode.frequencyBinCount);
              src.connect(analyserNode);
              analyserNode.connect(audioCtx.destination);
            }
          } catch {
            // AudioContext optional
          }
          const finish = () => {
            audio.onended = null;
            audio.onerror = null;
            if (currentAudioUrl === url) currentAudioUrl = null;
            URL.revokeObjectURL(url);
            if (currentAudio === audio) currentAudio = null;
            resolve();
          };
          audio.onended = finish;
          audio.onerror = finish;
          audio.play().catch(finish);
        });
        return url;
      }
    }
  } catch {
    if (myRunId !== speechRunId) return null;
    // Fallback to browser SpeechSynthesis below
  }

  if (myRunId !== speechRunId) return null;

  // 2. Browser SpeechSynthesis fallback (never oscillator beep)
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
      const targetBcp47 = LANG_LABELS[language]?.bcp47 || 'en-IN';
      let voices = window.speechSynthesis.getVoices();
      if (!voices.length) {
        await new Promise((resolve) => {
          window.speechSynthesis.onvoiceschanged = () => resolve();
          setTimeout(resolve, 250);
        });
        if (myRunId !== speechRunId) return null;
        voices = window.speechSynthesis.getVoices();
      }
      const matchedVoice =
        voices.find((v) => v.lang.toLowerCase() === targetBcp47.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(language.toLowerCase()));

      await new Promise((resolve) => {
        if (myRunId !== speechRunId) {
          resolve();
          return;
        }
        const utter = new SpeechSynthesisUtterance(text);
        window.__fluentApiUtterance = utter;
        utter.lang = targetBcp47;
        if (matchedVoice) utter.voice = matchedVoice;
        utter.rate = 0.92;
        utter.onend = () => resolve();
        utter.onerror = () => resolve();
        window.speechSynthesis.speak(utter);
      });
      return null;
    } catch {
      // ignore
    }
  }
  return null;
}

export function startBrowserSpeechRecognition(language = 'en', onResult, onError) {
  const SpeechRecognition =
    typeof window !== 'undefined' &&
    (window.SpeechRecognition || window.webkitSpeechRecognition);

  if (!SpeechRecognition) {
    onError?.('Voice recognition is not supported in this browser. Please use the tap buttons below.');
    return null;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = LANG_LABELS[language]?.bcp47 || 'en-IN';
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onresult = (event) => {
    const result = event.results?.[0]?.[0];
    if (result) {
      onResult?.(result.transcript, result.confidence ?? 0.9);
    }
  };
  recognition.onerror = (event) => {
    onError?.(event.error || 'Could not hear clearly. Please try again or tap a button.');
  };
  recognition.start();
  return recognition;
}

export const mascotApi = {
  onboardingStep: (payload) =>
    request('/api/mascot/onboarding/step', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),
  getScreenHelp: (payload) =>
    request('/api/mascot/help', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),
  transcribeBlob: async (blob, language = 'en') => {
    const form = new FormData();
    form.append('file', blob, 'recording.wav');
    form.append('language', language);
    return request('/api/mascot/speech/transcribe', {
      method: 'POST',
      body: form,
    });
  },
};

export const trackerApi = {
  listLearners: () => request('/api/learners'),
  getLearner: (id) => request(`/api/learners/${id}`),
  completeOnboarding: (payload) =>
    request('/api/learners/complete-onboarding', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),
  generateTimetable: (payload) =>
    request('/api/timetable/generate', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),
  getTimetable: (id) => request(`/api/timetable/${id}`),
  checkinStreak: (profile_id, completed = true) =>
    request('/api/streak/checkin', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ profile_id, completed }),
    }),
  evaluateMissedDay: (profile_id) =>
    request('/api/streak/evaluate', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ profile_id, completed: false }),
    }),
  getMotivation: (id) => request(`/api/motivation/${id}`),
  getDriAnalytics: () => request('/api/analytics/dri'),
  rollcall: (payload) =>
    request('/api/attendance/rollcall', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),
  toggleCompetency: (payload) =>
    request('/api/competencies/toggle', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),
  logCounseling: (payload) =>
    request('/api/analytics/counseling', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),
  recordActivity: (payload) =>
    request('/api/learner/activity', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),
};

export function stopSpeaking() {
  speechRunId += 1;
  if (currentTtsController) {
    try {
      currentTtsController.abort();
    } catch {
      // ignore
    }
    currentTtsController = null;
  }
  if (currentAudio) {
    try {
      currentAudio.onended = null;
      currentAudio.onerror = null;
      currentAudio.pause();
      currentAudio.currentTime = 0;
    } catch {
      // ignore
    }
    currentAudio = null;
  }
  if (currentAudioUrl) {
    try {
      URL.revokeObjectURL(currentAudioUrl);
    } catch {
      // ignore
    }
    currentAudioUrl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export const adaptiveApi = {
  verifyPin: (profileId, voicePin) =>
    request(`/api/learners/${profileId}/verify-pin`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ voice_pin: voicePin }),
    }),
  getHookStatus: (profileId) => request(`/api/learners/${profileId}/hook-status`),
  getDiagnostic: (profileId, subject = 'READING_WRITING') =>
    request(`/api/adaptive/${profileId}/diagnostic?subject=${encodeURIComponent(subject)}`),
  submitAdaptiveAnswer: (profileId, payload) =>
    request(`/api/adaptive/${profileId}/answer`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),
  getLessons: (profileId, subject = 'READING_WRITING') =>
    request(`/api/adaptive/${profileId}/lessons?subject=${encodeURIComponent(subject)}`),
  getLessonQuiz: (profileId, lessonId, subject = 'READING_WRITING') =>
    request(`/api/adaptive/${profileId}/lessons/${lessonId}/quiz?subject=${encodeURIComponent(subject)}`),
  submitLessonQuiz: (profileId, payload) =>
    request(`/api/adaptive/${profileId}/lessons/quiz/submit`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),
  getRecap: (profileId, subject = 'READING_WRITING') =>
    request(`/api/adaptive/${profileId}/recap?subject=${encodeURIComponent(subject)}`),
  getMilestoneExam: (profileId, subject = 'READING_WRITING') =>
    request(`/api/adaptive/${profileId}/milestone-exam?subject=${encodeURIComponent(subject)}`),
  submitMilestoneExam: (profileId, payload) =>
    request(`/api/adaptive/${profileId}/milestone-exam/submit`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),
  getCertificate: (profileId, subject = 'READING_WRITING') =>
    request(`/api/adaptive/${profileId}/certificate?subject=${encodeURIComponent(subject)}`),
  converse: (payload) =>
    request('/api/mascot/converse', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),
  askDoubt: (payload) =>
    request('/api/mascot/doubt', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),
  translateLesson: (payload) =>
    request('/api/lesson/translate', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),
  translateBatch: (texts, target_lang) =>
    request('/api/translate/batch', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ texts, target_lang }),
    }),
  mascotChat: (payload) =>
    request('/api/mascot/chat', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),
};

export const authApi = {
  register: (payload) =>
    request('/api/auth/register', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),
  login: (payload) =>
    request('/api/auth/login', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),
  volunteerLogin: (payload) =>
    request('/api/auth/volunteer-login', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),
  completeOnboarding: (profileId, payload) =>
    request(`/api/learners/${profileId}/complete-onboarding`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),
  saveOnboarding: (payload) =>
    request('/api/learner/onboarding', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),
  updateLanguage: (payload) =>
    request('/api/learner/language', {
      method: 'PATCH',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    }),
  getDashboard: (profileId) =>
    request(`/api/learner/dashboard?profile_id=${encodeURIComponent(profileId || 'demo-shreeja-kore')}`),
};
