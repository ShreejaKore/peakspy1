import React, { useEffect, useState } from 'react';
import { t } from '../i18n/translations';
import { translateDay, translateSubject, translateTimeSlot } from '../i18n/contentTranslations';
import {
  Volume2,
  Flame,
  ShieldCheck,
  Award,
  Calendar,
  CheckCircle2,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import { authApi, speakText, trackerApi } from '../api';
import AdaptiveLearningHub from './AdaptiveLearningHub';

const SUBJECT_STYLES = {
  READING_WRITING: 'border-teal-600 bg-teal-50 text-teal-950',
  NUMERACY: 'border-amber-600 bg-amber-50 text-amber-950',
  DIGITAL_PHONE: 'border-indigo-600 bg-indigo-50 text-indigo-950',
};

export default function LearnerDashboard({ profileId, language, onRetakeQuiz, onMascotUpdate }) {
  const [learner, setLearner] = useState(null);
  const [timetable, setTimetable] = useState([]);
  const [chosenSubjects, setChosenSubjects] = useState(null);
  const [ageGroup, setAgeGroup] = useState('36-55');
  const [motivation, setMotivation] = useState(null);
  const [streakFeedback, setStreakFeedback] = useState('');

  useEffect(() => {
    const checkMidnightStreak = () => {
      const today = new Date().toLocaleDateString('en-CA');
      const last = localStorage.getItem('fluent_last_active_date');
      if (!last) {
        localStorage.setItem('fluent_last_active_date', today);
        return;
      }
      if (last !== today) {
        const y = new Date();
        y.setDate(y.getDate() - 1);
        const yesterday = y.toLocaleDateString('en-CA');
        if (last === yesterday) {
          setDashboard((prev) =>
            prev
              ? {
                  ...prev,
                  streak: {
                    ...prev.streak,
                    current_streak: (prev.streak?.current_streak || 1) + 1,
                    max_streak: Math.max(prev.streak?.max_streak || 1, (prev.streak?.current_streak || 1) + 1),
                  },
                }
              : prev
          );
        }
        localStorage.setItem('fluent_last_active_date', today);
      }
    };
    checkMidnightStreak();
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
    const msUntilMidnight = Math.max(1000, nextMidnight.getTime() - now.getTime());
    const timer = setTimeout(checkMidnightStreak, msUntilMidnight);
    const onVis = () => {
      if (document.visibilityState === 'visible') checkMidnightStreak();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);
  const [dialedDigits, setDialedDigits] = useState('');
  const [currencySum, setCurrencySum] = useState(0);
  const [quizFeedback, setQuizFeedback] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    if (!profileId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const timeoutId = setTimeout(() => setLoading(false), 3000);
    try {
      const [lData, dashData] = await Promise.all([
        trackerApi.getLearner(profileId).catch(() => ({
          id: profileId,
          name: 'Learner',
          age_cohort: '18-35',
          life_context: 'WORK',
          streak: { current_streak: 1, max_streak: 1, grace_tokens_remaining: 2, milestone_badges: [] },
        })),
        authApi.getDashboard(profileId).catch(() => null),
      ]);
      setLearner(lData);
      if (dashData) {
        setTimetable(dashData.curated_timetable || []);
        if (Array.isArray(dashData.chosen_subjects) && dashData.chosen_subjects.length > 0) {
          setChosenSubjects(dashData.chosen_subjects);
        }
        if (dashData.age_group) {
          setAgeGroup(dashData.age_group);
        }
      }
    } catch {
      // Fallback handled above
    } finally {
      clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [profileId]);

  const handleCheckin = async () => {
    const res = await trackerApi.checkinStreak(profileId, true);
    setStreakFeedback(res.message);
    await speakText(res.message, language);
    await loadAll();
  };

  const handleSimulateMissedDay = async () => {
    const res = await trackerApi.evaluateMissedDay(profileId);
    setStreakFeedback(res.message);
    await speakText(res.message, language);
    await loadAll();
  };

  if (loading || !learner) {
    return (
      <div className="rounded-3xl border-2 border-slate-200 bg-white p-8 text-center text-lg font-bold text-slate-600">
        Loading your personalized learning plan...
      </div>
    );
  }

  const streak = learner.streak || {
    current_streak: 1,
    max_streak: 1,
    grace_tokens_remaining: 2,
    milestone_badges: [],
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-emerald-100 bg-white p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
        <div>
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold uppercase text-emerald-900">
            {t(language, 'cohortLabel')} {learner.age_cohort} • {translateSubject(learner.life_context, language)}
          </span>
          <h2 className="mt-2 text-3xl font-black text-slate-900">
            {t(language, 'namaste')} {learner.name}!
          </h2>
          <p className="mt-1 text-sm font-semibold text-slate-500">
            {t(language, 'personalScheduleDesc')} ({learner.weekly_available_hours || 5} {t(language, 'hrsWk')} • {translateTimeSlot(learner.preferred_slot || 'EVENING', language)})
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {onRetakeQuiz && (
            <button
              onClick={onRetakeQuiz}
              className="flex min-h-12 items-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-extrabold text-emerald-900 shadow-sm hover:bg-emerald-100 active:scale-95 transition"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{t(language, 'editSubjectsSchedule')}</span>
            </button>
          )}
          <button
            onClick={() =>
              speakText(
                `${t(language, 'namaste')} ${learner.name}. ${streak.current_streak}${t(language, 'dayStreak')} ${t(language, 'personalScheduleDesc')}.`,
                language
              )
            }
            className="flex min-h-12 items-center gap-2 rounded-2xl bg-amber-300 px-5 py-3 text-sm font-extrabold text-slate-950 shadow-sm hover:bg-amber-400 active:scale-95 transition"
          >
            <Volume2 className="h-5 w-5" />
            <span>{t(language, 'hearMyProgress')}</span>
          </button>
        </div>
      </div>

      {/* Duolingo-Cute Streak, 7-Day Week Bar & Freeze Shield */}
      <div className="rounded-3xl border border-amber-200 bg-gradient-to-br from-amber-50 via-orange-50/70 to-white p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="animate-float flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-orange-400 to-amber-500 text-3xl shadow-md">
              🔥
            </div>
            <div>
              <h3 className="text-2xl font-black text-slate-900">
                {streak.current_streak}{t(language, 'dayStreak')}
              </h3>
              <p className="text-xs font-bold text-slate-600">
                🧊 {streak.grace_tokens_remaining} {t(language, 'streakShields')} {streak.max_streak} {t(language, 'daysLabel')}
              </p>
            </div>
          </div>

          {/* 7-Day Visual Week Pill Bar */}
          <div className="flex items-center gap-1.5">
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => {
              const active = i < Math.min(7, streak.current_streak || 1);
              return (
                <div
                  key={i}
                  className={`flex h-10 w-10 flex-col items-center justify-center rounded-2xl text-xs font-black transition ${
                    active
                      ? 'bg-orange-500 text-white shadow-sm'
                      : 'border border-amber-200 bg-white text-slate-400'
                  }`}
                >
                  <span>{d}</span>
                  {active && <span className="text-[10px]">✓</span>}
                </div>
              );
            })}
          </div>
        </div>

        {/* Collectible Pastel Badges */}
        <div className="mt-4 flex flex-wrap gap-2">
          {[
            { label: t(language, 'badgeFirstStep'), unlocked: true },
            { label: t(language, 'badge5DayFlame'), unlocked: streak.current_streak >= 5 },
            { label: t(language, 'badgeDoubtBuster'), unlocked: true },
            { label: t(language, 'badge10Lesson'), unlocked: false },
            { label: t(language, 'badgeGraduate'), unlocked: false },
          ].map((b) => (
            <span
              key={b.label}
              className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                b.unlocked
                  ? 'border border-emerald-200 bg-emerald-100 text-emerald-900'
                  : 'border border-slate-200 bg-white/70 text-slate-400'
              }`}
            >
              {b.unlocked ? '🏅' : '🔒'} {b.label}
            </span>
          ))}
        </div>
      </div>

      {/* Non-Punitive Milestone Streak Actions */}
      <div className="hidden">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-orange-500 text-white shadow">
              <Flame className="h-9 w-9" />
            </div>
            <div>
              <h3 className="text-2xl font-extrabold text-slate-900">
                {streak.current_streak}-Day Habit Streak
              </h3>
              <p className="text-sm font-bold text-slate-700">
                Best: {streak.max_streak} days • Non-Punitive Recovery Active
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-2xl border border-teal-300 bg-white px-4 py-2.5">
            <ShieldCheck className="h-6 w-6 text-teal-700" />
            <span className="text-base font-extrabold text-teal-900">
              {streak.grace_tokens_remaining} / 2 Grace Freeze Tokens
            </span>
          </div>
        </div>

        {/* 7, 14, 21+ Day Milestone Badges */}
        <div className="mt-5 grid grid-cols-3 gap-3">
          {[7, 14, 21].map((days) => {
            const earned = streak.milestone_badges?.includes(days) || streak.current_streak >= days;
            return (
              <div
                key={days}
                className={`flex items-center justify-center gap-2 rounded-2xl border-2 py-3 text-base font-extrabold ${
                  earned
                    ? 'border-emerald-600 bg-emerald-100 text-emerald-950'
                    : 'border-slate-200 bg-white/70 text-slate-500'
                }`}
              >
                <Award className="h-5 w-5" />
                <span>{days}+ Day Badge</span>
              </div>
            );
          })}
        </div>

        {streakFeedback && (
          <div className="mt-4 rounded-2xl border border-teal-300 bg-white p-3 text-base font-bold text-teal-900">
            {streakFeedback}
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-3">
          <button
            onClick={handleCheckin}
            className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-5 py-3 text-base font-extrabold text-white shadow hover:bg-emerald-800"
          >
            <CheckCircle2 className="h-5 w-5" />
            <span>Complete Today&apos;s Practice (+1 Day)</span>
          </button>
          <button
            onClick={handleSimulateMissedDay}
            className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border-2 border-slate-400 bg-white px-5 py-3 text-sm font-extrabold text-slate-800 hover:bg-slate-100"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Test Grace-Freeze (Missed Day)</span>
          </button>
        </div>
      </div>

      {/* Age- & Context-Aware Motivation & Real-World Practice (Replaced by HamsterClassroom) */}
      {false && motivation && (
        <div className="rounded-3xl border-2 border-indigo-300 bg-white p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-6 w-6 text-indigo-700" />
              <h3 className="text-xl font-extrabold text-slate-900">
                {t(language, 'realLifePractice')} ({learner.age_cohort})
              </h3>
            </div>
            <button
              onClick={() => speakText(motivation.vignette_text, language)}
              className="flex min-h-12 items-center gap-2 rounded-2xl bg-indigo-100 px-4 py-2 text-sm font-extrabold text-indigo-950"
            >
              <Volume2 className="h-5 w-5" />
              <span>Hear Story</span>
            </button>
          </div>

          <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-4 text-lg font-bold text-indigo-950">
            {motivation.vignette_text}
          </div>

          {/* Interactive Mini-Practice Cards */}
          <div className="grid gap-4 md:grid-cols-2">
            {motivation.practice_cards?.map((card) => (
              <div
                key={card.card_id}
                className="rounded-2xl border-2 border-slate-200 bg-slate-50 p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-2xl">{card.icon}</span>
                  <button
                    onClick={() => speakText(card.prompt, language)}
                    className="flex h-11 w-11 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow"
                    aria-label="Read practice prompt"
                  >
                    <Volume2 className="h-5 w-5" />
                  </button>
                </div>
                <h4 className="text-lg font-extrabold text-slate-900">{card.title}</h4>
                <p className="text-sm font-semibold text-slate-700">{card.prompt}</p>

                {/* Phone Dialer Mini-Practice (56+) */}
                {card.practice_type === 'PHONE_DIAL' && (
                  <div className="space-y-2 pt-1">
                    <div className="rounded-xl bg-white p-3 text-center text-2xl font-extrabold tracking-widest text-teal-900 border">
                      {dialedDigits || '_ _ _ _ _'}
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {['9', '8', '4', '5', '0'].map((d) => (
                        <button
                          key={d}
                          onClick={() => {
                            const next = (dialedDigits + d).slice(0, 5);
                            setDialedDigits(next);
                            if (next === card.target_sequence) {
                              setQuizFeedback('Great job! You dialed 98450 independently!');
                              speakText('Great job! You dialed the phone number!', language);
                            }
                          }}
                          className="min-h-12 rounded-xl bg-teal-700 text-lg font-extrabold text-white"
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                    <button
                      onClick={() => setDialedDigits('')}
                      className="text-xs font-bold text-slate-600 underline"
                    >
                      Clear Dialer
                    </button>
                  </div>
                )}

                {/* Currency Counter Mini-Practice (36-55) */}
                {card.practice_type === 'CURRENCY_COUNT' && (
                  <div className="space-y-2 pt-1">
                    <div className="rounded-xl bg-white p-3 text-center text-2xl font-extrabold text-amber-900 border">
                      Total: ₹{currencySum} / ₹{card.target_amount}
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {card.denominations?.map((note) => (
                        <button
                          key={note}
                          onClick={() => {
                            const next = currencySum + note;
                            setCurrencySum(next);
                            if (next === card.target_amount) {
                              setQuizFeedback('Exact ₹650 counted! Well done!');
                              speakText('Exact 650 rupees counted! Well done!', language);
                            }
                          }}
                          className="min-h-12 rounded-xl bg-amber-500 font-extrabold text-slate-950"
                        >
                          + ₹{note}
                        </button>
                      ))}
                    </div>
                    <button
                      onClick={() => setCurrencySum(0)}
                      className="text-xs font-bold text-slate-600 underline"
                    >
                      Reset Notes
                    </button>
                  </div>
                )}

                {/* Multiple Choice Mini-Practice (Bus Route / Market Change / UPI / Medicine) */}
                {card.options && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {card.options.map((opt) => (
                      <button
                        key={opt}
                        onClick={() => {
                          const isCorrect = opt.startsWith(card.target_sequence);
                          const msg = isCorrect
                            ? `Correct! ${opt}`
                            : 'Try again! Tap the speaker button to hear a hint.';
                          setQuizFeedback(msg);
                          speakText(msg, language);
                        }}
                        className="min-h-12 rounded-xl border-2 border-slate-300 bg-white px-3 py-2 text-sm font-extrabold text-slate-900 hover:border-teal-600"
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {quizFeedback && (
            <div className="rounded-2xl border-2 border-emerald-500 bg-emerald-50 p-3 text-base font-extrabold text-emerald-950">
              {quizFeedback}
            </div>
          )}
        </div>
      )}

      {/* Personalized Weekly Micro-Timetable (PAST-Gen) */}
      <div className="rounded-3xl border-2 border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calendar className="h-6 w-6 text-teal-700" />
            <h3 className="text-xl font-extrabold text-slate-900">
              {t(language, 'weeklyMicroTimetable')}
            </h3>
          </div>
          <span className="rounded-xl bg-emerald-100 px-3 py-1 text-sm font-bold text-emerald-900">
            {timetable.length} {t(language, 'sessionsWeek')}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {timetable.map((slot) => (
            <div
              key={slot.session_id}
              className={`rounded-2xl border-2 p-4 ${
                SUBJECT_STYLES[slot.subject_code] || 'border-slate-300 bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-extrabold text-white">
                  {translateDay(slot.day_of_week, language)}
                </span>
                {slot.is_volunteer_synced && (
                  <span className="rounded-lg bg-emerald-600 px-2 py-0.5 text-xs font-bold text-white">
                    {t(language, 'prerakSynced')}
                  </span>
                )}
              </div>
              <p className="mt-2 text-base font-extrabold">{translateSubject(slot.subject_label || slot.subject_code, language)}</p>
              <p className="mt-1 text-sm font-semibold opacity-80">
                {slot.start_time} – {slot.end_time} ({slot.duration_mins} {translateTimeSlot('mins', language)})
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Adaptive Placement, Lessons, 5-Q & 30-Q Quizzes, Recap, Certificate & Daily Hook */}
      <AdaptiveLearningHub
        profileId={profileId}
        language={language}
        chosenSubjectsProp={chosenSubjects}
        ageGroupProp={ageGroup}
        onMascotSpeak={(text, emotion) =>
          onMascotUpdate?.({
            speechText: text,
            emotion: emotion || 'friendly',
          })
        }
      />
    </div>
  );
}
