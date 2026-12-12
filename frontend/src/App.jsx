import React, { useEffect, useState } from 'react';
import { Volume2, UserPlus, Home, ClipboardCheck } from 'lucide-react';
import { LANG_LABELS, mascotApi, speakText, trackerApi } from './api';
import VoiceMascot from './components/VoiceMascot';
import OnboardingWizard from './components/OnboardingWizard';
import LearnerDashboard from './components/LearnerDashboard';
import CoordinatorDashboard from './components/CoordinatorDashboard';

export default function App() {
  const initialTab =
    typeof window !== 'undefined' && window.location.pathname.includes('coordinator')
      ? 'coordinator'
      : 'onboarding';

  const [tab, setTab] = useState(initialTab);
  const [language, setLanguage] = useState('kn');
  const [learners, setLearners] = useState([]);
  const [activeProfileId, setActiveProfileId] = useState('demo-lakshmiamma');
  const [mascotState, setMascotState] = useState({
    speechText: '',
    emotion: 'friendly',
    ageCohort: null,
    contextTag: null,
  });

  const refreshLearners = async (selectId = null) => {
    try {
      const res = await trackerApi.listLearners();
      const list = res.learners || [];
      setLearners(list);
      if (selectId) {
        setActiveProfileId(selectId);
      } else if (list.length > 0 && !list.some((l) => l.id === activeProfileId)) {
        setActiveProfileId(list[0].id);
      }
    } catch {
      // Backend might still be starting
    }
  };

  useEffect(() => {
    refreshLearners();
  }, []);

  const screenId =
    tab === 'onboarding'
      ? 'SCREEN_PROFILE'
      : tab === 'learner'
      ? 'SCREEN_DASHBOARD'
      : 'SCREEN_DASHBOARD';

  const handleGlobalAudioHelp = async () => {
    try {
      const res = await mascotApi.getScreenHelp({
        screen_id: screenId,
        language,
        age_cohort: mascotState.ageCohort,
        context_tag: mascotState.contextTag,
      });
      setMascotState((prev) => ({ ...prev, speechText: res.speech_text }));
      await speakText(res.speech_text, language);
    } catch {
      await speakText('Tap any button on screen to begin.', language);
    }
  };

  return (
    <div className="min-h-screen pb-28">
      {/* High-Contrast Top Bar */}
      <header className="sticky top-0 z-40 border-b-2 border-teal-800 bg-teal-900 text-white shadow-md no-print">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="text-3xl">🦉</span>
            <div>
              <h1 className="text-lg font-extrabold leading-tight">
                Adult Literacy Tracker
              </h1>
              <p className="text-xs font-semibold text-teal-200">
                Voice-First ULLAS Registration &amp; Progress
              </p>
            </div>
          </div>

          {/* Role & Screen Switcher */}
          <nav className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setTab('onboarding')}
              className={`flex min-h-12 items-center gap-2 rounded-xl px-4 py-2 text-sm font-extrabold transition ${
                tab === 'onboarding'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-teal-800 text-white hover:bg-teal-700'
              }`}
            >
              <UserPlus className="h-4 w-4" />
              <span>Voice Onboarding</span>
            </button>

            <button
              onClick={() => setTab('learner')}
              className={`flex min-h-12 items-center gap-2 rounded-xl px-4 py-2 text-sm font-extrabold transition ${
                tab === 'learner'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-teal-800 text-white hover:bg-teal-700'
              }`}
            >
              <Home className="h-4 w-4" />
              <span>Learner Home</span>
            </button>

            <button
              onClick={() => setTab('coordinator')}
              className={`flex min-h-12 items-center gap-2 rounded-xl px-4 py-2 text-sm font-extrabold transition ${
                tab === 'coordinator'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-teal-800 text-white hover:bg-teal-700'
              }`}
            >
              <ClipboardCheck className="h-4 w-4" />
              <span>Coordinator</span>
            </button>

            {/* Persistent Audio Help Button on Every Screen */}
            <button
              onClick={handleGlobalAudioHelp}
              className="flex min-h-12 items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-extrabold text-slate-950 shadow hover:bg-emerald-400"
              aria-label="Read Screen Instructions Aloud"
            >
              <Volume2 className="h-5 w-5" />
              <span>Audio Help</span>
            </button>
          </nav>
        </div>

        {/* Sub-bar: Language + Learner Switcher */}
        <div className="border-t border-teal-800 bg-teal-950/70 px-4 py-2">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase text-teal-200">Language:</span>
              {Object.entries(LANG_LABELS).map(([code, meta]) => (
                <button
                  key={code}
                  onClick={() => setLanguage(code)}
                  className={`min-h-9 rounded-lg px-3 py-1 text-xs font-extrabold ${
                    language === code
                      ? 'bg-white text-teal-950'
                      : 'bg-teal-800 text-teal-100 hover:bg-teal-700'
                  }`}
                >
                  {meta.name}
                </button>
              ))}
            </div>

            {tab === 'learner' && learners.length > 0 && (
              <div className="flex items-center gap-2">
                <label htmlFor="learner-select" className="text-xs font-bold text-teal-200">
                  Learner:
                </label>
                <select
                  id="learner-select"
                  value={activeProfileId}
                  onChange={(e) => setActiveProfileId(e.target.value)}
                  className="min-h-9 rounded-lg bg-white px-3 py-1 text-xs font-extrabold text-slate-900"
                >
                  {learners.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.age_cohort})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="px-4 py-6">
        {tab === 'onboarding' && (
          <OnboardingWizard
            language={language}
            onLanguageChange={setLanguage}
            onMascotUpdate={setMascotState}
            onCompleted={async (newProfileId) => {
              await refreshLearners(newProfileId);
              setTab('learner');
            }}
          />
        )}

        {tab === 'learner' && (
          <LearnerDashboard
            profileId={activeProfileId}
            language={language}
            onMascotUpdate={setMascotState}
          />
        )}

        {tab === 'coordinator' && <CoordinatorDashboard />}
      </main>

      {/* Persistent On-Screen Voice Assistant Mascot */}
      <VoiceMascot
        language={language}
        screenId={screenId}
        ageCohort={mascotState.ageCohort}
        contextTag={mascotState.contextTag}
        speechText={mascotState.speechText}
        emotion={mascotState.emotion}
      />
    </div>
  );
}
