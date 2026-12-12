const JSON_HEADERS = { 'Content-Type': 'application/json' };

async function request(url, options = {}) {
  const res = await fetch(url, options);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Request failed: ${res.status}`);
  }
  return res.json();
}

export const LANG_LABELS = {
  kn: { name: 'ಕನ್ನಡ', bcp47: 'kn-IN' },
  hi: { name: 'हिन्दी', bcp47: 'hi-IN' },
  ta: { name: 'தமிழ்', bcp47: 'ta-IN' },
  en: { name: 'English', bcp47: 'en-IN' },
};

// Web Speech API + Backend TTS hybrid playback
export async function speakText(text, language = 'en') {
  if (!text) return null;
  let audioUrl = null;
  try {
    const res = await request('/api/mascot/speech/speak', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ text, language }),
    });
    audioUrl = res.audio_url;
  } catch {
    // Fallback to browser Web Speech API below
  }

  // Always prefer natural browser SpeechSynthesis if available, plus play backend cached WAV if desired
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = LANG_LABELS[language]?.bcp47 || 'en-IN';
      utter.rate = 0.92;
      window.speechSynthesis.speak(utter);
      return audioUrl;
    } catch {
      // ignore and try audio element
    }
  }

  if (audioUrl && typeof Audio !== 'undefined') {
    try {
      const audio = new Audio(audioUrl);
      await audio.play();
    } catch {
      // autoplay blocked or unavailable
    }
  }
  return audioUrl;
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
};
