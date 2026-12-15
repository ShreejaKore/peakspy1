import React, { useEffect, useRef, useState } from 'react';
import { Bell, Mic, Volume2 } from 'lucide-react';
import { authApi, adaptiveApi } from '../api';
import voiceCallEngine from '../utils/voiceCallEngine';

const speakText = (text, lang) => voiceCallEngine.speak(text, lang);
const stopSpeaking = () => voiceCallEngine.stopAll();
const startBrowserSpeechRecognition = (lang, onInterim, onFinal) =>
  voiceCallEngine.listen(lang, {
    onInterim,
    onResult: onFinal,
  });
import { t } from '../i18n/translations';
import TalkingHamster from './TalkingHamster';

export default function SplitOnboarding({ session, language, onComplete }) {
  const [ageCohort, setAgeCohort] = useState('36-55');
  const [lifeContext, setLifeContext] = useState('MARKET');
  const [subjects, setSubjects] = useState(['READING_WRITING', 'NUMERACY']);
  const [preferredSlot, setPreferredSlot] = useState('EVENING');
  const [weeklyHours, setWeeklyHours] = useState(5);
  const [speaking, setSpeaking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [listening, setListening] = useState(false);
  const [activeStage, setActiveStage] = useState('idle');
  const [activeSource, setActiveSource] = useState(null);
  const isBusy = activeStage === 'speaking' || activeStage === 'processing';
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [activeBellStep, setActiveBellStep] = useState(null);

  const runQuestionBellLoop = async (stepNum, questionText) => {
    stopSpeaking();
    setActiveBellStep(stepNum);
    setSpeaking(true);
    await speakText(questionText, language);
    setSpeaking(false);

    const listenTurn = (hist = []) => {
      setListening(true);
      startBrowserSpeechRecognition(
        language,
        async (transcript) => {
          setListening(false);
          if (!transcript?.trim()) return;
          setLiveTranscript(transcript);
          const nextHist = [...hist, { role: 'user', text: transcript }];
          try {
            const res = await adaptiveApi.mascotChat({
              profile_id: session.profile_id,
              message: transcript,
              language,
              mode: 'onboarding_question',
              onboarding_context: { step: stepNum },
              history: nextHist,
            });
            if (Array.isArray(res.matched_values) && res.matched_values.length > 0) {
              if (stepNum === 1) setAgeCohort(res.matched_values[0]);
              if (stepNum === 2) setLifeContext(res.matched_values[0]);
              if (stepNum === 3) setSubjects(res.matched_values);
              if (stepNum === 4) setPreferredSlot(res.matched_values[0]);
            }
            setSpeaking(true);
            await speakText(res.reply, language);
            setSpeaking(false);
            if (res.keep_listening) {
              listenTurn([...nextHist, { role: 'assistant', text: res.reply }]);
            } else {
              setActiveBellStep(null);
            }
          } catch {
            setActiveBellStep(null);
          }
        },
        () => setListening(false)
      );
    };
    listenTurn([]);
  };

  const greetingText = t(language, 'onboardGreeting').replace('{name}', session.name || 'Friend');

  useEffect(() => {
    setSpeaking(true);
    speakText(greetingText, language).finally(() => setSpeaking(false));
  }, [language]);

  const toggleSubject = (code) => {
    setSubjects((prev) =>
      prev.includes(code) ? (prev.length > 1 ? prev.filter((s) => s !== code) : prev) : [...prev, code]
    );
  };

  const handleDoubtBell = async () => {
    stopSpeaking();
    setPaused(true);
    setSpeaking(false);
    await speakText(t(language, 'doubtPrompt'), language);
  };

  const handleVoiceInput = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    const langMap = { en: 'en-IN', kn: 'kn-IN', hi: 'hi-IN', ta: 'ta-IN', te: 'te-IN', mr: 'mr-IN' };
    const rec = new SR();
    rec.lang = langMap[language] || 'en-IN';
    rec.interimResults = true;
    setListening(true);
    rec.onresult = (e) => {
      const tr = Array.from(e.results).map((r) => r[0].transcript).join(' ');
      setLiveTranscript(tr);
      const low = tr.toLowerCase();
      if (low.includes('18') || low.includes('young') || low.includes('first')) setAgeCohort('18-35');
      if (low.includes('36') || low.includes('40') || low.includes('second')) setAgeCohort('36-55');
      if (low.includes('56') || low.includes('senior') || low.includes('third')) setAgeCohort('56+');
      if (low.includes('morning')) setPreferredSlot('MORNING');
      if (low.includes('afternoon')) setPreferredSlot('AFTERNOON');
      if (low.includes('evening') || low.includes('night')) setPreferredSlot('EVENING');
      if (low.includes('read') || low.includes('english')) setSubjects((p) => (p.includes('READING_WRITING') ? p : [...p, 'READING_WRITING']));
      if (low.includes('math') || low.includes('money')) setSubjects((p) => (p.includes('NUMERACY') ? p : [...p, 'NUMERACY']));
      if (low.includes('digital') || low.includes('phone')) setSubjects((p) => (p.includes('DIGITAL_PHONE') ? p : [...p, 'DIGITAL_PHONE']));
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.start();
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    setSubmitError('');
    const ageMap = { '18-35': 26, '36-55': 44, '56+': 62 };
    // Persist chosenSubjects, age_cohort & preferred_slot into fluent_session immediately
    try {
      const raw = localStorage.getItem('fluent_session');
      if (raw) {
        const parsed = JSON.parse(raw);
        localStorage.setItem(
          'fluent_session',
          JSON.stringify({
            ...parsed,
            age_cohort: ageCohort,
            chosenSubjects: subjects,
            preferred_slot: preferredSlot,
            weekly_available_hours: weeklyHours,
            onboarding_completed: true,
          })
        );
      }
    } catch {
      // ignore storage error
    }
    try {
      await authApi.saveOnboarding({
        profile_id: session.profile_id,
        preferred_language: language,
        age_group: ageCohort,
        chosen_subjects: subjects,
        weekly_frequency: weeklyHours,
        free_time_slot: preferredSlot,
      });
      onComplete();
    } catch (err) {
      setSubmitError(err.message || 'Could not save to server, opening your plan...');
      onComplete();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-12">
      {/* Left Column (40% / 5 cols): Cute Mascot Studio */}
      <div className="lg:col-span-5">
        <div className="sticky top-24 flex flex-col items-center rounded-3xl border border-emerald-100 bg-gradient-to-b from-emerald-50/70 to-white p-7 text-center shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <TalkingHamster
            state={paused || listening ? 'listening' : speaking ? 'speaking' : 'idle'}
            language={language}
            size={210}
          />
          <div className="mt-5 rounded-3xl border border-amber-100 bg-amber-50/80 p-4 text-sm font-bold leading-relaxed text-slate-800">
            {paused ? t(language, 'doubtPrompt') : greetingText}
            {liveTranscript && (
              <p className="mt-2 rounded-xl bg-white px-3 py-1.5 text-xs font-extrabold text-emerald-800">
                🎤 "{liveTranscript}"
              </p>
            )}
          </div>

          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              onClick={() => {
                if (activeSource === 'replay_guide') {
                  voiceCallEngine.cancelAllVoice();
                  setLiveTranscript('');
                  setSpeaking(false);
                  setActiveStage('idle');
                  setActiveSource(null);
                  return;
                }
                voiceCallEngine.cancelAllVoice();
                setPaused(false);
                setActiveStage('speaking');
                setActiveSource('replay_guide');
                setSpeaking(true);
                voiceCallEngine.speak(greetingText, language, {
                  onEnd: () => {
                    setSpeaking(false);
                    setActiveStage('idle');
                    setActiveSource(null);
                  },
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700"
            >
              <Volume2 className="h-4 w-4" />
              {activeSource === 'replay_guide' ? '⏹ Stop' : t(language, 'replayGuide')}
            </button>

            <button
              onClick={() => {
                if (activeSource === 'speak_mascot') {
                  voiceCallEngine.cancelAllVoice();
                  setLiveTranscript('');
                  setListening(false);
                  setActiveStage('idle');
                  setActiveSource(null);
                  return;
                }
                voiceCallEngine.cancelAllVoice();
                setActiveStage('listening');
                setActiveSource('speak_mascot');
                setListening(true);
                handleVoiceInput();
              }}
              className={`inline-flex items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-extrabold text-white shadow-sm ${
                activeStage === 'listening' && activeSource === 'speak_mascot' ? 'animate-pulse bg-rose-500' : 'bg-indigo-500 hover:bg-indigo-600'
              }`}
            >
              <Mic className="h-4 w-4" />
              {activeStage === 'listening' && activeSource === 'speak_mascot' ? t(language, 'listening') : t(language, 'speakToMascot')}
            </button>

            <button
              onClick={() => {
                if (activeSource === 'doubt_bell') {
                  voiceCallEngine.cancelAllVoice();
                  setLiveTranscript('');
                  setActiveStage('idle');
                  setActiveSource(null);
                  return;
                }
                voiceCallEngine.cancelAllVoice();
                setActiveSource('doubt_bell');
                handleDoubtBell();
              }}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-rose-500 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-rose-600"
            >
              <Bell className="h-4 w-4" />
              {t(language, 'doubtBell')}
            </button>
          </div>
        </div>
      </div>

      {/* Right Column (60% / 7 cols): Personal Lifestyle & Goals Quiz */}
      <div className="lg:col-span-7">
        <div className="rounded-3xl border border-amber-100 bg-white p-7 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-6">
          <div>
            <h2 className="text-2xl font-black text-slate-900">{t(language, 'quizTitle')}</h2>
            <p className="mt-1 text-xs font-semibold text-slate-500">{t(language, 'quizSub')}</p>
          </div>

          {/* Q1: Age Group */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-extrabold text-slate-800">{t(language, 'qAge')}</p>
              <button
                type="button"
                onClick={() => {
                  if (activeSource === 'q1') {
                    voiceCallEngine.cancelAllVoice();
                    setLiveTranscript('');
                    setActiveStage('idle');
                    setActiveSource(null);
                    return;
                  }
                  voiceCallEngine.cancelAllVoice();
                  setActiveStage('speaking');
                  setActiveSource('q1');
                  runQuestionBellLoop(1, `${t(language, 'qAge')}. Options: ${t(language, 'age18')}, ${t(language, 'age36')}, ${t(language, 'age56')}`, ['18-35', '36-55', '56+']);
                }}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${activeSource === 'q1' ? 'bg-rose-500 text-white animate-pulse' : 'bg-amber-100 text-amber-900 hover:bg-amber-200'}`}
              >
                <Bell className="h-3.5 w-3.5" /> {activeSource === 'q1' && activeStage === 'speaking' ? '🔊 Reading...' : activeSource === 'q1' && activeStage === 'listening' ? '🎙️ Listening...' : 'Hear & Speak'}
              </button>
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {[
                { id: '18-35', label: t(language, 'age18') },
                { id: '36-55', label: t(language, 'age36') },
                { id: '56+', label: t(language, 'age56') },
              ].map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setAgeCohort(opt.id)}
                  className={`rounded-2xl border-2 p-3 text-xs font-bold transition ${
                    ageCohort === opt.id
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-950'
                      : 'border-slate-100 bg-[#FFFDF9] text-slate-700 hover:border-emerald-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Q2: Profession / Daily Life */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-extrabold text-slate-800">{t(language, 'qWork')}</p>
              <button
                type="button"
                onClick={() => {
                  if (activeSource === 'q2') {
                    voiceCallEngine.cancelAllVoice();
                    setLiveTranscript('');
                    setActiveStage('idle');
                    setActiveSource(null);
                    return;
                  }
                  voiceCallEngine.cancelAllVoice();
                  setActiveStage('speaking');
                  setActiveSource('q2');
                  runQuestionBellLoop(2, `${t(language, 'qWork')}. Options: ${t(language, 'workMarket')}, ${t(language, 'workFamily')}, ${t(language, 'workWork')}, ${t(language, 'workHealth')}`, ['MARKET', 'FAMILY', 'WORK', 'HEALTH']);
                }}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${activeSource === 'q2' ? 'bg-rose-500 text-white animate-pulse' : 'bg-amber-100 text-amber-900 hover:bg-amber-200'}`}
              >
                <Bell className="h-3.5 w-3.5" /> {activeSource === 'q2' && activeStage === 'speaking' ? '🔊 Reading...' : activeSource === 'q2' && activeStage === 'listening' ? '🎙️ Listening...' : 'Hear & Speak'}
              </button>
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {[
                { id: 'MARKET', label: t(language, 'workMarket') },
                { id: 'FAMILY', label: t(language, 'workFamily') },
                { id: 'WORK', label: t(language, 'workWork') },
                { id: 'HEALTH', label: t(language, 'workHealth') },
              ].map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setLifeContext(opt.id)}
                  className={`rounded-2xl border-2 p-3 text-xs font-bold transition ${
                    lifeContext === opt.id
                      ? 'border-amber-400 bg-amber-50 text-amber-950'
                      : 'border-slate-100 bg-[#FFFDF9] text-slate-700 hover:border-amber-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Q3: Subjects */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-extrabold text-slate-800">{t(language, 'qSubjects')}</p>
              <button
                type="button"
                onClick={() => {
                  if (activeSource === 'q3') {
                    voiceCallEngine.cancelAllVoice();
                    setLiveTranscript('');
                    setActiveStage('idle');
                    setActiveSource(null);
                    return;
                  }
                  voiceCallEngine.cancelAllVoice();
                  setActiveStage('speaking');
                  setActiveSource('q3');
                  runQuestionBellLoop(3, `${t(language, 'qSubjects')}. Options: ${t(language, 'subjLit')}, ${t(language, 'subjNum')}, ${t(language, 'subjDig')}`, ['READING_WRITING', 'NUMERACY', 'DIGITAL_PHONE']);
                }}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${activeSource === 'q3' ? 'bg-rose-500 text-white animate-pulse' : 'bg-amber-100 text-amber-900 hover:bg-amber-200'}`}
              >
                <Bell className="h-3.5 w-3.5" /> {activeSource === 'q3' && activeStage === 'speaking' ? '🔊 Reading...' : activeSource === 'q3' && activeStage === 'listening' ? '🎙️ Listening...' : 'Hear & Speak'}
              </button>
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {[
                { id: 'READING_WRITING', label: t(language, 'subjLit') },
                { id: 'NUMERACY', label: t(language, 'subjNum') },
                { id: 'DIGITAL_PHONE', label: t(language, 'subjDig') },
              ].map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => toggleSubject(opt.id)}
                  className={`rounded-2xl border-2 p-3 text-xs font-bold transition ${
                    subjects.includes(opt.id)
                      ? 'border-purple-400 bg-purple-50 text-purple-950'
                      : 'border-slate-100 bg-[#FFFDF9] text-slate-700 hover:border-purple-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Q4: Free Time & Weekly Hours */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-extrabold text-slate-800">{t(language, 'qTime')}</p>
              <button
                type="button"
                onClick={() => {
                  if (activeSource === 'q4') {
                    voiceCallEngine.cancelAllVoice();
                    setLiveTranscript('');
                    setActiveStage('idle');
                    setActiveSource(null);
                    return;
                  }
                  voiceCallEngine.cancelAllVoice();
                  setActiveStage('speaking');
                  setActiveSource('q4');
                  runQuestionBellLoop(4, `${t(language, 'qTime')}. Options: ${t(language, 'slotMorning')}, ${t(language, 'slotAfternoon')}, ${t(language, 'slotEvening')}`, ['MORNING', 'AFTERNOON', 'EVENING']);
                }}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${activeSource === 'q4' ? 'bg-rose-500 text-white animate-pulse' : 'bg-amber-100 text-amber-900 hover:bg-amber-200'}`}
              >
                <Bell className="h-3.5 w-3.5" /> {activeSource === 'q4' && activeStage === 'speaking' ? '🔊 Reading...' : activeSource === 'q4' && activeStage === 'listening' ? '🎙️ Listening...' : 'Hear & Speak'}
              </button>
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {[
                { id: 'MORNING', label: t(language, 'slotMorning') },
                { id: 'AFTERNOON', label: t(language, 'slotAfternoon') },
                { id: 'EVENING', label: t(language, 'slotEvening') },
              ].map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setPreferredSlot(opt.id)}
                  className={`rounded-2xl border-2 p-3 text-xs font-bold transition ${
                    preferredSlot === opt.id
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-950'
                      : 'border-slate-100 bg-[#FFFDF9] text-slate-700 hover:border-emerald-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-3">
              <span className="text-xs font-bold text-slate-600">{t(language, 'weeklyHours')}: {weeklyHours}h</span>
              <input
                type="range"
                min={2}
                max={14}
                value={weeklyHours}
                onChange={(e) => setWeeklyHours(Number(e.target.value))}
                className="flex-1 accent-emerald-600"
              />
            </div>
          </div>

          {submitError && <p className="rounded-xl bg-amber-50 p-2 text-xs font-bold text-amber-800">{submitError}</p>}

          <button
            onClick={handleSubmit}
            disabled={submitting}
            className="w-full rounded-2xl bg-emerald-600 py-4 text-sm font-black text-white shadow-sm hover:bg-emerald-700 active:scale-[0.99] transition"
          >
            {submitting ? '...' : t(language, 'buildPlanBtn')}
          </button>
        </div>
      </div>
    </div>
  );
}
