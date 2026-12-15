import React, { Component, useEffect, useState } from 'react';
import { BookOpen, HeartHandshake, LogOut, Sparkles } from 'lucide-react';
import { LANG_LABELS, authApi, trackerApi, speakText } from './api';
import { t } from './i18n/translations';
import FluentMascot from './components/FluentMascot';
import FluentLogo from './components/FluentLogo';
import VoiceMascot from './components/VoiceMascot';
import AuthCard from './components/AuthCard';
import SplitOnboarding from './components/SplitOnboarding';
import LearnerDashboard from './components/LearnerDashboard';
import CoordinatorDashboard from './components/CoordinatorDashboard';


const SPLASH_WORDS = ['FLUENT', 'ಫ್ಲೂಯೆಂಟ್', 'फ्लूएंट', 'ஃப்ளூயண்ட்', 'ఫ్లూయెంట్', 'फ्लूएंट', 'FLUENT'];
const SESSION_KEY = 'fluent_session';

const LANGUAGE_CARDS = [
  { code: 'en', title: 'English', subtitle: 'Tap to continue in English', greeting: 'Welcome to FLUENT! Let us learn together.' },
  { code: 'kn', title: 'ಕನ್ನಡ', subtitle: 'Kannada • ಕನ್ನಡದಲ್ಲಿ ಮುಂದುವರಿಯಿರಿ', greeting: 'ಫ್ಲೂಯೆಂಟ್‌ಗೆ ಸ್ವಾಗತ! ನಾವು ಜೊತೆಯಾಗಿ ಕಲಿಯೋಣ.' },
  { code: 'hi', title: 'हिन्दी', subtitle: 'Hindi • हिन्दी में आगे बढ़ें', greeting: 'फ्लूएंट में आपका स्वागत है! आइए मिलकर सीखें।' },
  { code: 'ta', title: 'தமிழ்', subtitle: 'Tamil • தமிழில் தொடரவும்', greeting: 'ஃப்ளூயண்டிற்கு நல்வரவு! நாம் சேர்ந்து கற்போம்.' },
  { code: 'te', title: 'తెలుగు', subtitle: 'Telugu • తెలుగులో కొనసాగండి', greeting: 'FLUENT కు స్వాగతం! మనం కలిసి నేర్చుకుందాం.' },
  { code: 'mr', title: 'मराठी', subtitle: 'Marathi • मराठीत पुढे जा', greeting: 'FLUENT मध्ये आपले स्वागत आहे! चला एकत्र शिकूया.' },
];

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMsg: '' };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, errorMsg: error?.message || 'Unexpected error' };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#FFFDF9] p-6 text-center">
          <h2 className="text-2xl font-black text-slate-900">Oops! Something went wrong</h2>
          <p className="mt-2 text-sm font-semibold text-rose-600">{this.state.errorMsg}</p>
          <button
            onClick={() => {
              localStorage.removeItem('fluent_session');
              window.location.reload();
            }}
            className="mt-4 rounded-2xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white"
          >
            Reset & Reload FLUENT
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}

function AppContent() {
  const savedSession = (() => {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  })();

  // Entry flow: 'splash' -> 'role' -> 'language' -> 'auth' -> 'app'
  const [entryStep, setEntryStep] = useState(savedSession ? 'app' : 'splash');
  const [splashIdx, setSplashIdx] = useState(0);
  const [splashLocked, setSplashLocked] = useState(false);

  const [role, setRole] = useState(savedSession?.role || null);
  const [language, setLanguage] = useState(
    localStorage.getItem('fluent_lang') || savedSession?.preferred_language || savedSession?.language || 'en'
  );
  const [theme, setTheme] = useState(() => localStorage.getItem('fluent_theme') || 'light');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('fluent_theme', theme);
  }, [theme]);
  const [session, setSession] = useState(savedSession);

  const [mascotState, setMascotState] = useState({
    speechText: '',
    emotion: 'friendly',
    ageCohort: null,
    contextTag: null,
  });

  // Screen 1: Multilingual Brand Splash shuffle -> lock onto FLUENT -> auto-advance
  useEffect(() => {
    if (entryStep !== 'splash') return;
    const timers = [
      setTimeout(() => setSplashIdx(1), 300),
      setTimeout(() => setSplashIdx(2), 600),
      setTimeout(() => setSplashIdx(3), 900),
      setTimeout(() => setSplashIdx(4), 1200),
      setTimeout(() => setSplashIdx(5), 1500),
      setTimeout(() => {
        setSplashIdx(6);
        setSplashLocked(true);
      }, 1800),
      setTimeout(() => setEntryStep('role'), 2600),
    ];
    return () => timers.forEach(clearTimeout);
  }, [entryStep]);

  const handleSelectRole = (chosenRole) => {
    setRole(chosenRole);
    setEntryStep('language');
  };

  const handleSelectLanguage = async (langObj) => {
    localStorage.setItem('fluent_lang', langObj.code);
    setLanguage(langObj.code);
    setEntryStep('auth');
    await speakText(langObj.greeting, langObj.code);
  };

  const handleAuthSuccess = (userSession) => {
    const chosenLang = localStorage.getItem('fluent_lang') || language || userSession.preferred_language || 'en';
    const nextSession = { ...userSession, preferred_language: chosenLang };
    setSession(nextSession);
    setRole(nextSession.role);
    setLanguage(chosenLang);
    localStorage.setItem('fluent_lang', chosenLang);
    localStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
    setEntryStep('app');
  };

  const handleOnboardingComplete = () => {
    const updated = { ...session, onboarding_completed: true };
    setSession(updated);
    localStorage.setItem(SESSION_KEY, JSON.stringify(updated));
  };

  useEffect(() => {
    if (!session?.profile_id || role !== 'learner') return undefined;
    const sendUnloadLogout = () => {
      try {
        const blob = new Blob(
          [JSON.stringify({ profile_id: session.profile_id, event_type: 'logout' })],
          { type: 'application/json' }
        );
        navigator.sendBeacon('/api/learner/activity', blob);
      } catch {
        // ignore
      }
    };
    window.addEventListener('beforeunload', sendUnloadLogout);
    return () => window.removeEventListener('beforeunload', sendUnloadLogout);
  }, [session?.profile_id, role]);

  const handleLogout = () => {
    if (session?.profile_id && role === 'learner') {
      trackerApi.recordActivity({ profile_id: session.profile_id, event_type: 'logout' }).catch(() => {});
    }
    localStorage.removeItem(SESSION_KEY);
    setSession(null);
    setRole(null);
    setEntryStep('role');
  };

  // SCREEN 1: Full-Screen Multilingual Brand Splash
  if (entryStep === 'splash') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-page)] px-6 text-center">
        <FluentLogo variant="hero" />
        <p className="mt-2 text-sm font-bold tracking-wide text-[var(--color-accent)]">{t(language, 'tagline')}</p>
        <button
          onClick={() => setEntryStep('role')}
          className="mt-10 rounded-full px-4 py-1.5 text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]"
        >
          {t(language, 'skip')}
        </button>
      </div>
    );
  }

  // SCREEN 2: Full-Screen Role Login Popup
  if (entryStep === 'role') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FFFDF9] px-4 py-8">
        <div className="w-full max-w-xl rounded-3xl border border-emerald-100 bg-white p-8 text-center shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex justify-center">
            <FluentMascot size={88} />
          </div>
          <h2 className="mt-4 text-3xl font-black text-slate-900">{t(language, 'welcomeTitle')}</h2>
          <p className="mt-1.5 text-sm font-semibold text-slate-500">{t(language, 'whoIsUsing')}</p>

          <div className="mt-7 grid gap-4 sm:grid-cols-2">
            <button
              onClick={() => handleSelectRole('learner')}
              className="group flex flex-col items-center rounded-3xl border-2 border-emerald-200 bg-emerald-50/70 p-6 text-center transition hover:border-emerald-500 hover:bg-emerald-50 hover:shadow-md active:scale-95"
            >
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm group-hover:scale-105 transition">
                <BookOpen className="h-8 w-8" />
              </div>
              <span className="mt-4 text-xl font-black text-emerald-950">{t(language, 'learnerRole')}</span>
              <span className="mt-1 text-xs font-semibold text-emerald-800">{t(language, 'learnerDesc')}</span>
            </button>

            <button
              onClick={() => handleSelectRole('volunteer')}
              className="group flex flex-col items-center rounded-3xl border-2 border-purple-200 bg-purple-50/70 p-6 text-center transition hover:border-purple-500 hover:bg-purple-50 hover:shadow-md active:scale-95"
            >
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-purple-600 text-white shadow-sm group-hover:scale-105 transition">
                <HeartHandshake className="h-8 w-8" />
              </div>
              <span className="mt-4 text-xl font-black text-purple-950">{t(language, 'volunteerRole')}</span>
              <span className="mt-1 text-xs font-semibold text-purple-800">{t(language, 'volunteerDesc')}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // SCREEN 3: Full-Screen Preferred Language Picker
  if (entryStep === 'language') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FFFDF9] px-4 py-8">
        <div className="w-full max-w-xl rounded-3xl border border-amber-200 bg-white p-8 text-center shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex justify-center">
            <FluentMascot size={76} />
          </div>
          <h2 className="mt-4 text-2xl font-black text-slate-900">{t(language, 'chooseLanguage')}</h2>
          <p className="mt-1 text-xs font-semibold text-slate-500">{t(language, 'languageSub')}</p>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {LANGUAGE_CARDS.map((lang) => (
              <button
                key={lang.code}
                onClick={() => handleSelectLanguage(lang)}
                className="flex flex-col items-center justify-center rounded-3xl border-2 border-slate-200 bg-[#FFFDF9] p-5 text-center transition hover:border-emerald-500 hover:bg-emerald-50/60 hover:shadow-sm active:scale-95"
              >
                <span className="text-2xl font-black text-slate-900">{lang.title}</span>
                <span className="mt-1 text-xs font-semibold text-slate-500">{lang.subtitle}</span>
              </button>
            ))}
          </div>

          <button onClick={() => setEntryStep('role')} className="mt-6 text-xs font-bold text-slate-400 hover:text-slate-600">
            {t(language, 'backToRole')}
          </button>
        </div>
      </div>
    );
  }

  // SCREEN 4: Real Per-User Auth Card
  if (entryStep === 'auth' || !session) {
    return (
      <AuthCard
        role={role || 'learner'}
        language={language}
        onSuccess={handleAuthSuccess}
        onBack={() => setEntryStep('role')}
      />
    );
  }

  // SCREEN 5: Ultra-Clean FLUENT Top Bar + Role-Separated Portal
  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] pb-24">
      <header className="no-print sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-card)]/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <FluentLogo variant="brand" size="sm" />
            <span className="hidden sm:inline-flex rounded-full bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-3 py-1 text-xs font-extrabold text-[var(--text-primary)]">
              {role === 'volunteer' ? `Welcome, ${session.name}!` : `${t(language, 'hiUser')}, ${session.name}!`}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]"
              aria-label="Toggle Theme"
            >
              {theme === 'light' ? '🌙 Dark' : '☀️ Light'}
            </button>
            {role !== 'volunteer' && (
              <select
                value={language}
                onChange={(e) => {
                  const newLang = e.target.value;
                  localStorage.setItem('fluent_lang', newLang);
                  setLanguage(newLang);
                  if (session?.profile_id) {
                    authApi.updateLanguage({ profile_id: session.profile_id, preferred_language: newLang }).catch(() => {});
                  }
                }}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)]"
                aria-label="Language"
              >
                {Object.entries(LANG_LABELS).map(([code, meta]) => (
                  <option key={code} value={code}>
                    {meta.name}
                  </option>
                ))}
              </select>
            )}

            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)] hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{role === 'volunteer' ? 'Log Out' : t(language, 'logout')}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        {role === 'learner' ? (
          !session.onboarding_completed ? (
            <SplitOnboarding
              session={session}
              language={language}
              onComplete={handleOnboardingComplete}
            />
          ) : (
            <LearnerDashboard
              profileId={session.profile_id}
              language={language}
              onRetakeQuiz={() => {
                const updated = { ...session, onboarding_completed: false };
                setSession(updated);
                localStorage.setItem(SESSION_KEY, JSON.stringify(updated));
              }}
              onMascotUpdate={(update) => setMascotState((prev) => ({ ...prev, ...update }))}
            />
          )
        ) : (
          <CoordinatorDashboard language={language} onSelectLearner={() => {}} />
        )}
      </main>
    </div>
  );
}
