import React, { useEffect, useRef, useState } from 'react';
import { Award, Bell, CheckCircle2, Lock, Mic, Play, RotateCcw, Sparkles, Volume2, X } from 'lucide-react';
import { adaptiveApi, trackerApi, speakText, stopSpeaking, startBrowserSpeechRecognition } from '../api';
import { t } from '../i18n/translations';
import { translateChapterOrLesson } from '../i18n/contentTranslations';
import { matchSpokenOption } from '../utils/voiceOptionMatcher';
import TalkingHamster from './TalkingHamster';

const WORLDS = [
  { name: 'World 1: Sunny Meadow', bg: 'from-emerald-100 via-lime-50 to-amber-50', accent: 'bg-emerald-500' },
  { name: 'World 2: Local Market', bg: 'from-amber-100 via-orange-50 to-rose-50', accent: 'bg-amber-500' },
  { name: 'World 3: Town & Bank', bg: 'from-sky-100 via-indigo-50 to-purple-50', accent: 'bg-indigo-500' },
  { name: 'World 4: Starry Summit', bg: 'from-purple-100 via-fuchsia-50 to-amber-50', accent: 'bg-purple-600' },
];

export default function HamsterClassroom({
  profileId,
  subject,
  language,
  lessons = [],
  completedLessons = [],
  onLessonCompleted,
  onOpenRecap,
  onOpenMilestone,
}) {
  const [activeLesson, setActiveLesson] = useState(null);
  const [translatedLesson, setTranslatedLesson] = useState(null);
  const [translating, setTranslating] = useState(false);
  const [translatedTitles, setTranslatedTitles] = useState({});
  const [slideIdx, setSlideIdx] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [subtitle, setSubtitle] = useState('');
  const prevLangRef = useRef(language);

  // Translate Candy-Crush lesson titles whenever lessons or language changes
  useEffect(() => {
    let cancelled = false;
    if (language === 'en' || !lessons.length) {
      setTranslatedTitles({});
      return undefined;
    }
    const titles = lessons.map((l) => l.title || '');
    adaptiveApi
      .translateBatch(titles, language)
      .then((res) => {
        if (cancelled || !Array.isArray(res?.translations)) return;
        const map = {};
        lessons.forEach((l, i) => {
          map[l.lesson_id] = res.translations[i] || l.title;
        });
        setTranslatedTitles(map);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [lessons, language]);

  // Translate active lesson and re-speak slide ONLY when language changes mid-lesson
  useEffect(() => {
    const langChanged = prevLangRef.current !== language;
    prevLangRef.current = language;
    if (!langChanged) return undefined;
    stopSpeaking();
    setIsSpeaking(false);
    let cancelled = false;
    if (!activeLesson) {
      setTranslatedLesson(null);
      return undefined;
    }
    if (language === 'en') {
      setTranslatedLesson(activeLesson);
      const slide = activeLesson.slides?.[slideIdx];
      const script = slide ? `${slide.heading}. ${slide.body}` : `${activeLesson.title}. ${activeLesson.real_world_scenario}`;
      setSubtitle(script);
      setIsSpeaking(true);
      speakText(script, 'en').finally(() => {
        if (!cancelled) setIsSpeaking(false);
      });
      return () => {
        cancelled = true;
      };
    }
    setTranslating(true);
    const w = getWorldForSeq(activeLesson.sequence);
    adaptiveApi
      .translateLesson({
        lesson_id: activeLesson.lesson_id,
        world_title: w.name,
        lesson_title: activeLesson.title,
        real_world_scenario: activeLesson.real_world_scenario,
        slides: activeLesson.slides || [],
        quiz_questions: activeLesson.quiz_questions || [],
        target_lang: language,
      })
      .then(async (tr) => {
        if (cancelled) return;
        const merged = {
          ...activeLesson,
          title: tr.lesson_title || activeLesson.title,
          real_world_scenario: tr.real_world_scenario || activeLesson.real_world_scenario,
          slides: tr.slides?.length ? tr.slides : activeLesson.slides,
          quiz_questions: tr.quiz_questions?.length ? tr.quiz_questions : activeLesson.quiz_questions,
        };
        setTranslatedLesson(merged);
        setTranslating(false);
        const s = merged.slides?.[slideIdx];
        const script = s ? `${s.heading}. ${s.body}` : `${merged.title}. ${merged.real_world_scenario}`;
        setSubtitle(script);
        setIsSpeaking(true);
        await speakText(script, language);
        if (!cancelled) setIsSpeaking(false);
      })
      .catch(() => {
        if (!cancelled) {
          setTranslatedLesson(activeLesson);
          setTranslating(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [language]);

  // 5-Question Quiz Popup state
  const [quizModal, setQuizModal] = useState(null);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [highlightedOpt, setHighlightedOpt] = useState(null);
  const [quizFeedback, setQuizFeedback] = useState('');

  const getWorldForSeq = (seq) => {
    if (seq <= 3) return WORLDS[0];
    if (seq <= 6) return WORLDS[1];
    if (seq <= 9) return WORLDS[2];
    return WORLDS[3];
  };

  const openLessonStage = async (lesson, startSlide = 0) => {
    setActiveLesson(lesson);
    setSlideIdx(startSlide);
    setIsPaused(false);
    let target = lesson;
    if (language !== 'en') {
      if (translatedLesson && translatedLesson.lesson_id === lesson.lesson_id) {
        target = translatedLesson;
      } else {
        setTranslating(true);
        try {
          const w = getWorldForSeq(lesson.sequence);
          const tr = await adaptiveApi.translateLesson({
            lesson_id: lesson.lesson_id,
            world_title: w.name,
            lesson_title: lesson.title,
            real_world_scenario: lesson.real_world_scenario,
            slides: lesson.slides || [],
            quiz_questions: lesson.quiz_questions || [],
            target_lang: language,
          });
          target = {
            ...lesson,
            title: tr.lesson_title || lesson.title,
            real_world_scenario: tr.real_world_scenario || lesson.real_world_scenario,
            slides: tr.slides?.length ? tr.slides : lesson.slides,
            quiz_questions: tr.quiz_questions?.length ? tr.quiz_questions : lesson.quiz_questions,
          };
          setTranslatedLesson(target);
        } catch {
          target = lesson;
        } finally {
          setTranslating(false);
        }
      }
    } else {
      setTranslatedLesson(lesson);
    }
    const slide = target.slides?.[startSlide];
    if (profileId) {
      trackerApi.recordActivity({
        profile_id: profileId,
        event_type: 'slide_viewed',
        subject,
        lesson_id: lesson.lesson_id,
        lesson_title: lesson.title,
        slides_done: startSlide + 1,
      }).catch(() => {});
    }
    const script = slide ? `${slide.heading}. ${slide.body}` : `${target.title}. ${target.real_world_scenario}`;
    setSubtitle(script);
    setIsSpeaking(true);
    await speakText(script, language);
    setIsSpeaking(false);
  };

  const handleDoubtBell = async () => {
    stopSpeaking();
    setIsSpeaking(false);
    setIsPaused(true);
    const prompt = t(language, 'doubtPrompt');
    setSubtitle(prompt);
    await speakText(prompt, language);
  };

  const handleTwoWaySpeak = () => {
    setIsListening(true);
    startBrowserSpeechRecognition(
      language,
      async (transcript) => {
        setIsListening(false);
        if (!transcript || !transcript.trim()) return;
        setSubtitle(`You asked: "${transcript}"\n\nHamster is thinking...`);
        try {
          const currentSlide = activeLesson?.slides?.[slideIdx];
          const res = await adaptiveApi.askDoubt({
            question: transcript,
            language,
            subject,
            lesson_title: activeLesson?.title,
            slide_context: currentSlide ? `${currentSlide.heading}: ${currentSlide.body}` : activeLesson?.real_world_scenario,
            interrupted_by_bell: isPaused,
          });
          setSubtitle(`You asked: "${transcript}"\n\n🐹 ${res.reply}`);
          setIsSpeaking(true);
          await speakText(res.reply, language);
          setIsSpeaking(false);
        } catch {
          setSubtitle('Sorry, I could not hear that clearly. Please tap Speak and try again!');
        }
      },
      () => setIsListening(false)
    );
  };

  const startQuizPopup = async () => {
    stopSpeaking();
    setIsSpeaking(false);
    const displayObj = translatedLesson || activeLesson;
    const localQuestions = displayObj?.quiz_questions;
    const res = localQuestions?.length === 5
      ? { lesson_id: activeLesson.lesson_id, questions: localQuestions }
      : await adaptiveApi.getLessonQuiz(profileId, activeLesson.lesson_id, subject);
    setQuizModal(res);
    setQuizIdx(0);
    setQuizScore(0);
    setQuizFeedback('');
    if (res.questions?.[0]) {
      await narrateQuizQuestion(res.questions[0]);
    }
  };

  const narrateQuizQuestion = async (q) => {
    stopSpeaking();
    setHighlightedOpt('QUESTION');
    setIsSpeaking(true);
    await speakText(q.question_text, language);
    for (const [optId, meta] of Object.entries(q.options || {})) {
      setHighlightedOpt(optId);
      await speakText(`${optId}: ${meta.text}`, language);
    }
    setHighlightedOpt(null);
    setIsSpeaking(false);
  };

  const handleQuizSelect = async (optId) => {
    const q = quizModal.questions[quizIdx];
    const meta = q.options[optId];
    const isCorrect = Boolean(meta?.is_correct);
    const nextScore = isCorrect ? quizScore + 1 : quizScore;
    setQuizScore(nextScore);
    setQuizFeedback(meta?.voice_feedback || (isCorrect ? 'Great!' : 'Good try!'));
    setIsSpeaking(true);
    await speakText(meta?.voice_feedback || '', language);
    setIsSpeaking(false);

    if (quizIdx + 1 < quizModal.questions.length) {
      const nextQ = quizModal.questions[quizIdx + 1];
      setQuizIdx(quizIdx + 1);
      setQuizFeedback('');
      await narrateQuizQuestion(nextQ);
    } else {
      await adaptiveApi.submitLessonQuiz(profileId, {
        subject_code: subject,
        lesson_id: activeLesson.lesson_id,
        score: nextScore,
        total_questions: quizModal.questions.length,
      });
      trackerApi.recordActivity({
        profile_id: profileId,
        event_type: 'lesson_completed',
        subject,
        lesson_id: activeLesson.lesson_id,
        lesson_title: activeLesson.title,
        slides_done: activeLesson.slides?.length || 4,
        score: nextScore,
        total_questions: quizModal.questions.length,
      }).catch(() => {});
      setQuizModal(null);
      setActiveLesson(null);
      onLessonCompleted?.();
    }
  };

  // ------------------------------------------------------------------
  // VIEW 1: Candy Crush Winding Level Map
  // ------------------------------------------------------------------
  if (!activeLesson) {
    return (
      <div className="rounded-3xl border border-emerald-100 bg-gradient-to-b from-emerald-50/70 via-amber-50/50 to-purple-50/70 p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-3">
            <TalkingHamster size={52} language={language} />
            <div>
              <h3 className="text-xl font-black text-slate-900">{t(language, 'candyCrushPath')}</h3>
              <p className="text-xs font-bold text-emerald-700">{t(language, 'tapAnyLevel')}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={onOpenRecap} className="inline-flex items-center gap-1 rounded-2xl bg-amber-300 px-4 py-2 text-xs font-extrabold text-slate-950">
              <RotateCcw className="h-4 w-4" /> {t(language, 'quickRecap')}
            </button>
            <button onClick={onOpenMilestone} className="inline-flex items-center gap-1 rounded-2xl bg-purple-600 px-4 py-2 text-xs font-extrabold text-white">
              <Award className="h-4 w-4" /> {t(language, 'milestoneExam')}
            </button>
          </div>
        </div>

        {/* Winding Level Nodes */}
        <div className="mx-auto max-w-md space-y-5 py-2">
          {lessons.map((lesson, idx) => {
            const done = completedLessons.includes(lesson.lesson_id);
            const world = getWorldForSeq(lesson.sequence);
            const offsetClass = idx % 2 === 0 ? 'translate-x-0 sm:-translate-x-10' : 'translate-x-0 sm:translate-x-10';
            return (
              <div key={lesson.lesson_id} className={`flex flex-col items-center ${offsetClass}`}>
                {(idx === 0 || idx === 3 || idx === 6) && (
                  <span className="mb-2 rounded-full bg-white/90 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-slate-700 shadow-sm">
                    {translateChapterOrLesson(world.name, language)}
                  </span>
                )}
                <button
                  onClick={() => openLessonStage(lesson)}
                  className={`group relative flex h-20 w-20 flex-col items-center justify-center rounded-full border-4 border-white text-white shadow-lg transition hover:scale-110 active:scale-95 ${
                    done ? 'bg-emerald-500' : world.accent
                  }`}
                >
                  {done ? <CheckCircle2 className="h-7 w-7" /> : <Play className="h-7 w-7" />}
                  <span className="text-[11px] font-black">{t(language, 'lvlShort')} {lesson.sequence}</span>
                </button>
                <p className="mt-1.5 max-w-[220px] text-center text-xs font-extrabold text-slate-800">{translatedTitles[lesson.lesson_id] || translateChapterOrLesson(lesson.title, language)}</p>
              </div>
            );
          })}

          {/* Level 10 Boss Milestone */}
          <div className="flex flex-col items-center pt-2">
            <span className="mb-2 rounded-full bg-purple-100 px-3 py-1 text-[11px] font-black uppercase text-purple-900">
              {translateChapterOrLesson(WORLDS[3].name, language)}
            </span>
            <button
              onClick={onOpenMilestone}
              className="flex h-24 w-24 flex-col items-center justify-center rounded-full border-4 border-amber-300 bg-purple-600 text-white shadow-xl transition hover:scale-110"
            >
              <Award className="h-8 w-8 text-amber-300" />
              <span className="text-[11px] font-black">{t(language, 'bossLabel')}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ------------------------------------------------------------------
  // VIEW 2: Full-Screen Talking Tom / Airlearn Hamster Stage
  // ------------------------------------------------------------------
  const world = getWorldForSeq(activeLesson.sequence);

  return (
    <div className={`fixed inset-0 z-50 flex flex-col justify-between bg-gradient-to-b ${world.bg} p-4 sm:p-8`}>
      {/* Top Bar with Prev / Next Lesson Flipper */}
      <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-2">
        <span className="rounded-full bg-white/90 px-4 py-1.5 text-xs font-black text-slate-800 shadow-sm">
          {translateChapterOrLesson(world.name, language)} • {t(language, 'levelLabel')} {activeLesson.sequence}
        </span>
        <div className="flex items-center gap-2">
          {activeLesson.sequence > 1 && (
            <button
              onClick={() => {
                const prev = lessons.find((l) => l.sequence === activeLesson.sequence - 1);
                if (prev) openLessonStage(prev);
              }}
              className="rounded-full bg-white/90 px-3 py-1.5 text-xs font-extrabold text-slate-700 shadow-sm hover:bg-white"
            >
              ← {t(language, 'prevLesson').replace('← ', '')}
            </button>
          )}
          {activeLesson.sequence < lessons.length && (
            <button
              onClick={() => {
                const nxt = lessons.find((l) => l.sequence === activeLesson.sequence + 1);
                if (nxt) openLessonStage(nxt);
              }}
              className="rounded-full bg-white/90 px-3 py-1.5 text-xs font-extrabold text-slate-700 shadow-sm hover:bg-white"
            >
              {t(language, 'nextLesson')}
            </button>
          )}
          <button
            onClick={() => {
              stopSpeaking();
              setActiveLesson(null);
            }}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow-sm hover:bg-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Center Talking-Tom Illustrated Hamster */}
      <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
        <TalkingHamster
          state={isPaused || isListening ? 'listening' : isSpeaking ? 'speaking' : 'idle'}
          language={language}
          size={240}
        />

        {/* 4-Slide Interactive Teaching Card */}
        {(() => {
          const displayLesson = translatedLesson && translatedLesson.lesson_id === activeLesson.lesson_id ? translatedLesson : activeLesson;
          const slide = displayLesson.slides?.[slideIdx];
          if (!slide) {
            return (
              <div className="mt-6 w-full rounded-3xl border-2 border-white bg-white/95 p-5 shadow-lg">
                <div className="flex items-center justify-center gap-1.5 text-xs font-extrabold uppercase text-emerald-700">
                  <Sparkles className="h-4 w-4 text-amber-500" />
                  <span>{displayLesson.title}</span>
                </div>
                <p className="mt-2 text-base font-bold leading-relaxed text-slate-900">{subtitle || displayLesson.real_world_scenario}</p>
              </div>
            );
          }
          return (
            <div className="mt-5 w-full rounded-3xl border-2 border-white bg-white/95 p-5 shadow-lg text-left">
              {translating && (
                <p className="mb-2 text-xs font-bold text-amber-700 animate-pulse">{t(language, 'translatingLesson')}</p>
              )}
              <div className="flex items-center justify-between text-xs font-extrabold uppercase text-emerald-700">
                <span>{slide.label}</span>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-900">
                  {slide.callout}
                </span>
              </div>
              <h4 className="mt-2 text-lg font-black text-slate-900">{slide.heading}</h4>
              <p className="mt-1.5 text-sm font-bold leading-relaxed text-slate-700">
                {isPaused ? subtitle : slide.body}
              </p>
              <div className="mt-4 flex items-center justify-between">
                <button
                  disabled={slideIdx === 0}
                  onClick={() => openLessonStage(activeLesson, slideIdx - 1)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 disabled:opacity-40"
                >
                  {t(language, 'prevSlide')}
                </button>
                {slideIdx < displayLesson.slides.length - 1 ? (
                  <button
                    onClick={() => openLessonStage(activeLesson, slideIdx + 1)}
                    className="rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    {t(language, 'nextSlide')}
                  </button>
                ) : (
                  <button
                    onClick={startQuizPopup}
                    className="rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-indigo-700"
                  >
                    {t(language, 'startQuiz5Q')}
                  </button>
                )}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Bottom Controls: Speak, Doubt Bell, Replay, Done -> Quiz */}
      <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-center gap-3">
        <button
          onClick={handleTwoWaySpeak}
          className={`inline-flex items-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-extrabold text-white shadow-md transition ${
            isListening ? 'animate-pulse bg-rose-600' : 'bg-emerald-600 hover:bg-emerald-700'
          }`}
        >
          <Mic className="h-5 w-5" />
          <span>{isListening ? t(language, 'listening') : t(language, 'speakToMascot')}</span>
        </button>

        <button
          onClick={handleDoubtBell}
          className="inline-flex items-center gap-2 rounded-2xl bg-rose-500 px-5 py-3.5 text-sm font-extrabold text-white shadow-md hover:bg-rose-600"
        >
          <Bell className="h-5 w-5" />
          <span>{t(language, 'doubtBell')}</span>
        </button>

        <button
          onClick={() => openLessonStage(activeLesson)}
          className="inline-flex items-center gap-2 rounded-2xl bg-amber-300 px-5 py-3.5 text-sm font-extrabold text-slate-950 shadow-md hover:bg-amber-400"
        >
          <Volume2 className="h-5 w-5" />
          <span>{t(language, 'listen')}</span>
        </button>

        <button
          onClick={startQuizPopup}
          className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-6 py-3.5 text-sm font-extrabold text-white shadow-md hover:bg-indigo-700"
        >
          <span>{t(language, 'doneLessonQuiz')}</span>
        </button>
      </div>

      {/* Automatic 5-Question Interactive Quiz Popup */}
      {quizModal && quizModal.questions?.[quizIdx] && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase text-emerald-700">
                {t(language, 'fiveQuestionQuiz')} • {quizIdx + 1} / {quizModal.questions.length}
              </span>
              <span className="text-xs font-bold text-slate-500">{t(language, 'scoreLabel')}: {quizScore}</span>
            </div>
            <h3 className={`text-lg font-black text-slate-900 rounded-xl p-2 ${highlightedOpt === 'QUESTION' ? 'bg-amber-100' : ''}`}>
              {quizModal.questions[quizIdx].question_text}
            </h3>
            <div className="flex gap-2">
              <button
                onClick={() => narrateQuizQuestion(quizModal.questions[quizIdx])}
                className="inline-flex items-center gap-1 rounded-xl bg-amber-300 px-3 py-1.5 text-xs font-bold text-slate-950"
              >
                <Volume2 className="h-3.5 w-3.5" /> {t(language, 'replayLabel')}
              </button>
              <button
                onClick={() =>
                  startBrowserSpeechRecognition(language, (tr) => {
                    const m = matchSpokenOption(tr, quizModal.questions[quizIdx].options);
                    if (m) handleQuizSelect(m);
                  })
                }
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
              >
                <Mic className="h-3.5 w-3.5" /> {t(language, 'speakAnswer')}
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {Object.entries(quizModal.questions[quizIdx].options).map(([optId, meta]) => (
                <button
                  key={optId}
                  onClick={() => handleQuizSelect(optId)}
                  className={`rounded-2xl border p-3 text-left text-sm font-bold transition ${
                    highlightedOpt === optId
                      ? 'border-amber-500 bg-amber-100 ring-2 ring-amber-300'
                      : 'border-slate-200 bg-slate-50 hover:bg-emerald-50'
                  }`}
                >
                  {optId}. {meta.text}
                </button>
              ))}
            </div>
            {quizFeedback && <p className="rounded-xl bg-amber-50 p-3 text-xs font-bold text-amber-900">{quizFeedback}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
