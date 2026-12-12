import React, { useState } from 'react';
import {
  Volume2,
  Mic,
  CheckCircle2,
  BookOpen,
  Calculator,
  Smartphone,
  Clock,
  Calendar,
  Flame,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import {
  LANG_LABELS,
  mascotApi,
  speakText,
  startBrowserSpeechRecognition,
  trackerApi,
} from '../api';

const TRACK_CARDS = [
  {
    id: 'READING_WRITING',
    code: 'S_lit',
    weight: '0.40',
    title: 'Basic Script & Signature Writing',
    desc: 'Write your name cleanly, read signboards & medicine labels.',
    icon: BookOpen,
    color: 'border-teal-600 bg-teal-50 text-teal-900',
  },
  {
    id: 'NUMERACY',
    code: 'S_num',
    weight: '0.35',
    title: 'Everyday Numeracy & Currency',
    desc: 'Count ₹50, ₹100, ₹500 notes, bus numbers & market change.',
    icon: Calculator,
    color: 'border-amber-600 bg-amber-50 text-amber-950',
  },
  {
    id: 'DIGITAL_PHONE',
    code: 'S_dig',
    weight: '0.25',
    title: 'Digital & Phone Literacy',
    desc: 'Dial family numbers, navigate smartphone & safe UPI basics.',
    icon: Smartphone,
    color: 'border-indigo-600 bg-indigo-50 text-indigo-950',
  },
];

const TIME_SLOTS = [
  { id: 'MORNING', label: 'Early Morning', sub: '07:00 AM - 08:30 AM', icon: '🌅' },
  { id: 'AFTERNOON', label: 'Afternoon', sub: '02:00 PM - 03:30 PM', icon: '☀️' },
  { id: 'EVENING', label: 'Late Evening', sub: '06:00 PM - 07:30 PM', icon: '🌙' },
];

const QUICK_SAMPLE_ANSWERS = {
  STATE_NAME: ['Lakshmi', 'Ramesh', 'Kavitha'],
  STATE_AGE_WORK: ['I am 60, homemaker', 'I am 42, farmer at market', 'I am 25, shop worker'],
  STATE_BASELINE: ['Yes, I can sign my name', 'No, I am starting fresh'],
};

export default function OnboardingWizard({
  language,
  onLanguageChange,
  onMascotUpdate,
  onCompleted,
}) {
  const [step, setStep] = useState(1);
  const [sessionId, setSessionId] = useState(null);
  const [fsmPayload, setFsmPayload] = useState(null);
  const [spokenInput, setSpokenInput] = useState('');
  const [listening, setListening] = useState(false);
  const [loading, setLoading] = useState(false);

  // Step 3 state
  const [selectedTracks, setSelectedTracks] = useState(['READING_WRITING', 'NUMERACY']);
  const [weeklyHours, setWeeklyHours] = useState(6);
  const [preferredSlot, setPreferredSlot] = useState('EVENING');

  // Step 4 state
  const [completedData, setCompletedData] = useState(null);

  const syncMascot = async (payload) => {
    setFsmPayload(payload);
    if (payload.session_id) setSessionId(payload.session_id);
    onMascotUpdate?.({
      speechText: payload.speech_text,
      emotion: payload.mascot_emotion,
      ageCohort: payload.parsed_entities?.age_cohort,
      contextTag: payload.parsed_entities?.life_context,
    });
    await speakText(payload.speech_text, language);
  };

  const handleStartVoiceOnboarding = async () => {
    setLoading(true);
    try {
      const welcome = await mascotApi.onboardingStep({ language });
      const p1 = await mascotApi.onboardingStep({
        session_id: welcome.session_id,
        language,
        confirm_choice: `lang_${language}`,
      });
      await syncMascot(p1);
      setStep(2);
    } finally {
      setLoading(false);
    }
  };

  const sendFsmTurn = async ({ transcript = null, asrConfidence = 1.0, confirmChoice = null }) => {
    setLoading(true);
    try {
      const payload = await mascotApi.onboardingStep({
        session_id: sessionId,
        language,
        transcript,
        asr_confidence: asrConfidence,
        confirm_choice: confirmChoice,
      });
      await syncMascot(payload);
      setSpokenInput('');

      // When FSM reaches STATE_TRACKS_HOURS, transition to visual Step 3 cards
      if (payload.state === 'STATE_TRACKS_HOURS') {
        setStep(3);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleMicCapture = () => {
    setListening(true);
    startBrowserSpeechRecognition(
      language,
      (transcript, confidence) => {
        setListening(false);
        setSpokenInput(transcript);
        sendFsmTurn({ transcript, asrConfidence: confidence });
      },
      () => {
        setListening(false);
      }
    );
  };

  const toggleTrack = (trackId) => {
    setSelectedTracks((prev) => {
      if (prev.includes(trackId)) {
        return prev.length > 1 ? prev.filter((t) => t !== trackId) : prev;
      }
      return [...prev, trackId];
    });
  };

  const handleGenerateSchedule = async () => {
    setLoading(true);
    try {
      // Finalize FSM into STATE_COMPLETED so LearnerProfileModel is created
      let profileId = fsmPayload?.parsed_entities?.profile_id;
      if (!profileId) {
        const trackChoice =
          selectedTracks.length === 3
            ? 'track_all'
            : selectedTracks.length === 1 && selectedTracks[0] === 'NUMERACY'
            ? 'track_num_only'
            : 'track_read_num';

        const finalFsm = await mascotApi.onboardingStep({
          session_id: sessionId,
          language,
          transcript: `${weeklyHours} hours ${preferredSlot.toLowerCase()}`,
          confirm_choice: trackChoice,
        });
        profileId = finalFsm.parsed_entities?.profile_id;
      }

      const result = await trackerApi.completeOnboarding({
        profile_id: profileId,
        selected_tracks: selectedTracks,
        weekly_hours: weeklyHours,
        preferred_slot: preferredSlot,
      });

      setCompletedData(result);
      setStep(4);
      const confirmMsg = `Wonderful ${result.profile.name}! Your personalized ${weeklyHours}-hour weekly schedule and Day 1 learning streak are ready!`;
      onMascotUpdate?.({
        speechText: confirmMsg,
        emotion: 'celebrating',
        ageCohort: result.profile.age_cohort,
        contextTag: result.profile.life_context,
      });
      await speakText(confirmMsg, language);
    } finally {
      setLoading(false);
    }
  };

  const currentFsmState = fsmPayload?.state || 'STATE_NAME';
  const samples = QUICK_SAMPLE_ANSWERS[currentFsmState] || [];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* 4-Step Progress Bar */}
      <div className="rounded-3xl border-2 border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-4 gap-2">
          {[
            { num: 1, label: 'Welcome' },
            { num: 2, label: 'About You' },
            { num: 3, label: 'Goals & Hours' },
            { num: 4, label: 'Your Plan' },
          ].map((s) => (
            <div
              key={s.num}
              className={`flex items-center justify-center gap-2 rounded-2xl px-3 py-3 text-sm font-bold transition ${
                step === s.num
                  ? 'bg-teal-700 text-white shadow'
                  : step > s.num
                  ? 'bg-emerald-100 text-emerald-900'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20 text-sm font-extrabold">
                {step > s.num ? '✓' : s.num}
              </span>
              <span className="hidden sm:inline">{s.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* STEP 1: Welcome & Mascot Orientation */}
      {step === 1 && (
        <div className="rounded-3xl border-2 border-teal-700 bg-white p-6 sm:p-8 shadow-md space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-4 py-1.5 text-sm font-bold text-amber-900">
                <Sparkles className="h-4 w-4" /> ULLAS / Nav Bharat Saaksharta
              </span>
              <h2 className="mt-3 text-3xl font-extrabold text-slate-900">
                Welcome! Learning Has No Age Limit
              </h2>
            </div>
            <button
              onClick={() =>
                speakText(
                  'Namaste! Welcome to your Adult Literacy Companion. Choose your language and tap Start Voice Registration.',
                  language
                )
              }
              className="flex min-h-14 items-center gap-2 rounded-2xl bg-amber-400 px-5 py-3 text-base font-extrabold text-slate-950 shadow hover:bg-amber-300"
            >
              <Volume2 className="h-6 w-6" />
              <span>Hear Welcome</span>
            </button>
          </div>

          {/* Optimistic Orientation Card */}
          <div className="grid gap-4 rounded-2xl border-2 border-amber-200 bg-amber-50/70 p-5 sm:grid-cols-3">
            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <div className="text-3xl">📞</div>
              <h3 className="mt-2 text-lg font-bold text-slate-900">Call Family</h3>
              <p className="mt-1 text-sm text-slate-700">Dial phone numbers & read bus boards independently.</p>
            </div>
            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <div className="text-3xl">💵</div>
              <h3 className="mt-2 text-lg font-bold text-slate-900">Market Confidence</h3>
              <p className="mt-1 text-sm text-slate-700">Count ₹50, ₹100, ₹500 notes & verify change.</p>
            </div>
            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <div className="text-3xl">✍️</div>
              <h3 className="mt-2 text-lg font-bold text-slate-900">Sign With Pride</h3>
              <p className="mt-1 text-sm text-slate-700">Write your signature & use safe digital UPI.</p>
            </div>
          </div>

          {/* Language Selection */}
          <div>
            <p className="mb-3 text-base font-bold text-slate-800">
              1. Choose Your Spoken Language:
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {Object.entries(LANG_LABELS).map(([code, meta]) => (
                <button
                  key={code}
                  onClick={() => onLanguageChange(code)}
                  className={`min-h-16 rounded-2xl border-2 px-4 py-3 text-lg font-extrabold transition ${
                    language === code
                      ? 'border-teal-700 bg-teal-700 text-white shadow-md'
                      : 'border-slate-300 bg-white text-slate-900 hover:border-teal-500'
                  }`}
                >
                  {meta.name}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={handleStartVoiceOnboarding}
            disabled={loading}
            className="flex min-h-16 w-full items-center justify-center gap-3 rounded-2xl bg-emerald-700 px-6 py-4 text-xl font-extrabold text-white shadow-lg hover:bg-emerald-800 active:scale-[0.99] transition"
          >
            <span>{loading ? 'Starting...' : 'Start Voice Registration'}</span>
            <ArrowRight className="h-6 w-6" />
          </button>
        </div>
      )}

      {/* STEP 2: Spoken "Tell Me About Yourself" & Baseline Diagnostics */}
      {step === 2 && fsmPayload && (
        <div className="rounded-3xl border-2 border-teal-700 bg-white p-6 sm:p-8 shadow-md space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="rounded-full bg-teal-100 px-3 py-1 text-xs font-extrabold uppercase text-teal-900">
                {fsmPayload.state}
              </span>
              <h2 className="mt-2 text-2xl font-extrabold text-slate-900">
                Tell Me About Yourself
              </h2>
            </div>
            <button
              onClick={() => speakText(fsmPayload.speech_text, language)}
              className="flex min-h-14 items-center gap-2 rounded-2xl bg-amber-400 px-5 py-3 text-base font-extrabold text-slate-950 hover:bg-amber-300"
            >
              <Volume2 className="h-6 w-6" />
              <span>Repeat Question</span>
            </button>
          </div>

          <div className="rounded-2xl border-2 border-teal-200 bg-teal-50 p-5 text-xl font-bold text-teal-950">
            {fsmPayload.speech_text}
          </div>

          {/* Visual Confirm Options from FSM */}
          {fsmPayload.confirm_options && fsmPayload.confirm_options.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {fsmPayload.confirm_options.map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => sendFsmTurn({ confirmChoice: opt.id })}
                  disabled={loading}
                  className="flex min-h-16 items-center justify-center gap-3 rounded-2xl border-2 border-teal-700 bg-white px-5 py-4 text-lg font-extrabold text-teal-900 shadow-sm hover:bg-teal-50 active:scale-95 transition"
                >
                  <span className="text-2xl">{opt.icon || '👆'}</span>
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          )}

          {/* Voice Mic + Quick Tap Fallback (Zero keyboard required) */}
          {!fsmPayload.requires_visual_confirm && (
            <div className="space-y-4">
              <button
                onClick={handleMicCapture}
                disabled={listening || loading}
                className={`flex min-h-20 w-full items-center justify-center gap-3 rounded-2xl px-6 py-4 text-xl font-extrabold text-white shadow-lg transition ${
                  listening
                    ? 'animate-pulse bg-rose-600'
                    : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                <Mic className="h-7 w-7" />
                <span>{listening ? 'Listening... Speak Now' : 'Tap & Speak Your Answer'}</span>
              </button>

              {samples.length > 0 && (
                <div>
                  <p className="mb-2 text-sm font-bold text-slate-600">
                    Or tap a quick voice-free example (for noisy rooms / testing):
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {samples.map((sample) => (
                      <button
                        key={sample}
                        onClick={() => sendFsmTurn({ transcript: sample, asrConfidence: 0.95 })}
                        disabled={loading}
                        className="min-h-12 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-base font-bold text-slate-800 hover:bg-amber-100"
                      >
                        “{sample}”
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Optional text fallback for desktop testing */}
              <div className="flex gap-2 pt-2">
                <input
                  type="text"
                  value={spokenInput}
                  onChange={(e) => setSpokenInput(e.target.value)}
                  placeholder="Optional: type simulated speech..."
                  className="min-h-12 flex-1 rounded-xl border border-slate-300 px-4 text-base"
                />
                <button
                  onClick={() =>
                    spokenInput.trim() &&
                    sendFsmTurn({ transcript: spokenInput.trim(), asrConfidence: 0.95 })
                  }
                  disabled={loading || !spokenInput.trim()}
                  className="min-h-12 rounded-xl bg-slate-800 px-5 font-bold text-white disabled:opacity-40"
                >
                  Send
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* STEP 3: Goals & Weekly Hour Budget */}
      {step === 3 && (
        <div className="rounded-3xl border-2 border-teal-700 bg-white p-6 sm:p-8 shadow-md space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-extrabold text-slate-900">
              Choose Your Learning Goals & Weekly Hours
            </h2>
            <button
              onClick={() =>
                speakText(
                  'Tap the subjects you want to learn, choose how many hours per week you have, and pick your best time of day.',
                  language
                )
              }
              className="flex min-h-12 items-center gap-2 rounded-2xl bg-amber-400 px-4 py-2 text-base font-extrabold text-slate-950"
            >
              <Volume2 className="h-5 w-5" />
              <span>Read Aloud</span>
            </button>
          </div>

          {/* Track Cards */}
          <div className="grid gap-4 sm:grid-cols-3">
            {TRACK_CARDS.map((card) => {
              const Icon = card.icon;
              const active = selectedTracks.includes(card.id);
              return (
                <div
                  key={card.id}
                  onClick={() => toggleTrack(card.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === 'Enter' && toggleTrack(card.id)}
                  className={`cursor-pointer rounded-2xl border-2 p-4 transition ${
                    active
                      ? `${card.color} ring-4 ring-teal-600/30`
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <Icon className="h-8 w-8" />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        speakText(`${card.title}. ${card.desc}`, language);
                      }}
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-white/80 text-slate-900 shadow"
                      aria-label={`Read ${card.title} aloud`}
                    >
                      <Volume2 className="h-5 w-5" />
                    </button>
                  </div>
                  <h3 className="mt-3 text-lg font-extrabold">{card.title}</h3>
                  <p className="mt-1 text-sm">{card.desc}</p>
                  <div className="mt-3 flex items-center justify-between text-xs font-bold uppercase">
                    <span>{card.code} (wt {card.weight})</span>
                    <span>{active ? '✓ Selected' : 'Tap to Add'}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Weekly Hours (2 to 14 hrs) */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
                <Clock className="h-6 w-6 text-teal-700" />
                <span>Weekly Available Hours:</span>
              </div>
              <span className="rounded-xl bg-teal-700 px-4 py-1.5 text-xl font-extrabold text-white">
                {weeklyHours} hrs / week
              </span>
            </div>
            <input
              type="range"
              min={2}
              max={14}
              value={weeklyHours}
              onChange={(e) => setWeeklyHours(Number(e.target.value))}
              className="mt-4 h-4 w-full cursor-pointer accent-teal-700"
            />
            <div className="mt-3 flex flex-wrap gap-2">
              {[2, 4, 6, 8, 10, 12, 14].map((h) => (
                <button
                  key={h}
                  onClick={() => setWeeklyHours(h)}
                  className={`min-h-12 min-w-14 rounded-xl px-4 py-2 text-base font-extrabold ${
                    weeklyHours === h
                      ? 'bg-teal-700 text-white'
                      : 'border border-slate-300 bg-white text-slate-800'
                  }`}
                >
                  {h}h
                </button>
              ))}
            </div>
          </div>

          {/* Preferred Time Slot */}
          <div>
            <p className="mb-3 text-base font-extrabold text-slate-900">
              Preferred Time Around Your Work:
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              {TIME_SLOTS.map((slot) => (
                <button
                  key={slot.id}
                  onClick={() => setPreferredSlot(slot.id)}
                  className={`flex min-h-16 flex-col items-center justify-center rounded-2xl border-2 p-4 transition ${
                    preferredSlot === slot.id
                      ? 'border-teal-700 bg-teal-700 text-white shadow'
                      : 'border-slate-300 bg-white text-slate-900'
                  }`}
                >
                  <span className="text-2xl">{slot.icon}</span>
                  <span className="mt-1 text-lg font-extrabold">{slot.label}</span>
                  <span className="text-xs opacity-85">{slot.sub}</span>
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={handleGenerateSchedule}
            disabled={loading}
            className="flex min-h-16 w-full items-center justify-center gap-3 rounded-2xl bg-emerald-700 px-6 py-4 text-xl font-extrabold text-white shadow-lg hover:bg-emerald-800"
          >
            <Calendar className="h-6 w-6" />
            <span>{loading ? 'Generating Your Plan...' : 'Create My Weekly Timetable'}</span>
          </button>
        </div>
      )}

      {/* STEP 4: Automated Schedule Generation & Streak Init */}
      {step === 4 && completedData && (
        <div className="rounded-3xl border-2 border-emerald-700 bg-white p-6 sm:p-8 shadow-md space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <div>
                <h2 className="text-2xl font-extrabold text-slate-900">
                  Welcome, {completedData.profile.name}!
                </h2>
                <p className="text-sm font-bold text-emerald-800">
                  Cohort: {completedData.profile.age_cohort} • {completedData.timetable.total_micro_slots} × 45-min Sessions/Week
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-2xl bg-amber-100 px-4 py-3 text-amber-950 font-extrabold">
              <Flame className="h-6 w-6 text-orange-600" />
              <span>Day {completedData.streak.current_streak} Streak Started!</span>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {completedData.timetable.slots.map((slot) => (
              <div
                key={slot.session_id}
                className="rounded-2xl border-2 border-slate-200 bg-slate-50 p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-lg bg-teal-700 px-2.5 py-1 text-xs font-extrabold text-white">
                    {slot.day_of_week}
                  </span>
                  {slot.is_volunteer_synced && (
                    <span className="rounded-lg bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-900">
                      Volunteer Synced
                    </span>
                  )}
                </div>
                <p className="mt-2 text-base font-extrabold text-slate-900">
                  {slot.subject_label}
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-600">
                  {slot.start_time} – {slot.end_time} ({slot.duration_mins} min)
                </p>
              </div>
            ))}
          </div>

          <button
            onClick={() => onCompleted?.(completedData.profile.id)}
            className="flex min-h-16 w-full items-center justify-center gap-3 rounded-2xl bg-teal-700 px-6 py-4 text-xl font-extrabold text-white shadow-lg hover:bg-teal-800"
          >
            <span>Go to My Daily Learning Home</span>
            <ArrowRight className="h-6 w-6" />
          </button>
        </div>
      )}
    </div>
  );
}
