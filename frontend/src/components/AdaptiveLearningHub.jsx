import React, { useEffect, useState } from 'react';
import { Award, Bell, BookOpen, CheckCircle2, Flame, Mic, Play, RotateCcw, ShieldCheck, Volume2 } from 'lucide-react';
import { adaptiveApi, speakText, stopSpeaking, startBrowserSpeechRecognition } from '../api';
import { t } from '../i18n/translations';
import { matchSpokenOption } from '../utils/voiceOptionMatcher';
import FluentMascot from './FluentMascot';
import HamsterClassroom from './HamsterClassroom';
import { SYLLABUS, SUBJECT_LIST, getCurriculumForLearner } from '../data/syllabusData';

const LEVEL_BACKGROUNDS = {
  LEVEL_1: 'from-emerald-50 via-lime-50 to-amber-50 border-emerald-200',
  LEVEL_2: 'from-amber-50 via-orange-50 to-rose-50 border-amber-200',
  LEVEL_3: 'from-indigo-50 via-purple-50 to-sky-50 border-indigo-200',
};

const SUBJECTS = [
  { code: 'READING_WRITING', label: 'Reading & Writing' },
  { code: 'NUMERACY', label: 'Basic Maths & Money' },
  { code: 'DIGITAL_PHONE', label: 'Digital & Phone' },
];

export default function AdaptiveLearningHub({ profileId, language, chosenSubjectsProp, ageGroupProp, onMascotSpeak }) {
  const savedProfile = (() => {
    try {
      return JSON.parse(localStorage.getItem('fluent_session') || '{}');
    } catch {
      return {};
    }
  })();
  const chosenSubjects = Array.isArray(chosenSubjectsProp) && chosenSubjectsProp.length > 0
    ? chosenSubjectsProp
    : Array.isArray(savedProfile.chosenSubjects) && savedProfile.chosenSubjects.length > 0
    ? savedProfile.chosenSubjects
    : ['READING_WRITING', 'NUMERACY', 'DIGITAL_PHONE'];
  const ageGroup = ageGroupProp || savedProfile.age_cohort || '36-55';
  const ageCurriculum = getCurriculumForLearner(ageGroup, chosenSubjects);
  const visibleSubjects = SUBJECT_LIST.filter((s) => chosenSubjects.includes(s.code));

  const [subject, setSubject] = useState(visibleSubjects[0]?.code || 'READING_WRITING');

  useEffect(() => {
    if (visibleSubjects.length > 0 && !chosenSubjects.includes(subject)) {
      setSubject(visibleSubjects[0].code);
    }
  }, [chosenSubjectsProp]);
  const [hook, setHook] = useState(null);
  const [pinInput, setPinInput] = useState('1234');
  const [verified, setVerified] = useState(false);

  // Mode: 'hub' | 'diagnostic' | 'lesson' | 'quiz' | 'recap' | 'milestone' | 'certificate'
  const [mode, setMode] = useState('hub');
  const [lessonsData, setLessonsData] = useState(null);
  const [activeLesson, setActiveLesson] = useState(null);

  // Diagnostic state
  const [diagData, setDiagData] = useState(null);
  const [diagFeedback, setDiagFeedback] = useState(null);

  // 5-Q Lesson Quiz or 30-Q Milestone Exam state
  const [quizData, setQuizData] = useState(null);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [quizFeedback, setQuizFeedback] = useState(null);

  // Recap & Certificate
  const [recapData, setRecapData] = useState(null);
  const [certData, setCertData] = useState(null);
  const [highlightedOpt, setHighlightedOpt] = useState(null);
  const [listeningAns, setListeningAns] = useState(false);

  const narrateQuestionAndOptions = async (qText, optionsObj) => {
    stopSpeaking();
    setHighlightedOpt('QUESTION');
    await speakText(qText, language);
    for (const [optId, meta] of Object.entries(optionsObj || {})) {
      setHighlightedOpt(optId);
      await speakText(`Option ${optId}: ${meta.text}`, language);
    }
    setHighlightedOpt(null);
  };

  const handleVoiceAnswer = (optionsObj, onSelect) => {
    setListeningAns(true);
    startBrowserSpeechRecognition(
      language,
      async (transcript) => {
        setListeningAns(false);
        const matched = matchSpokenOption(transcript, optionsObj);
        if (matched) {
          setHighlightedOpt(matched);
          await speakText(`Selecting Option ${matched}`, language);
          onSelect(matched);
        } else {
          await speakText('Please tap an option or say Option A, B, C, or D.', language);
        }
      },
      () => setListeningAns(false)
    );
  };

  const loadHub = async () => {
    if (!profileId) return;
    try {
      const [h, l, c] = await Promise.all([
        adaptiveApi.getHookStatus(profileId),
        adaptiveApi.getLessons(profileId, subject),
        adaptiveApi.getCertificate(profileId, subject),
      ]);
      setHook(h);
      setLessonsData(l);
      if (c.awarded) setCertData(c.certificate);
      else setCertData(null);
    } catch {
      // ignore initial load error
    }
  };

  useEffect(() => {
    loadHub();
  }, [profileId, subject]);

  const handleVerifyPin = async () => {
    try {
      await adaptiveApi.verifyPin(profileId, pinInput);
      setVerified(true);
      const msg = 'Identity verified! Welcome back to your personal learning plan.';
      onMascotSpeak?.(msg, 'celebrating');
      await speakText(msg, language);
    } catch {
      // ignore
    }
  };

  const startDiagnostic = async () => {
    const res = await adaptiveApi.getDiagnostic(profileId, subject);
    let finalRes = res;
    if (language !== 'en' && res?.question) {
      try {
        const optEntries = Object.entries(res.question.options || {});
        const texts = [res.question.question_text, ...optEntries.map(([, m]) => m.text || '')];
        const tr = await adaptiveApi.translateBatch(texts, language);
        const list = tr?.translations || texts;
        const newOpts = {};
        optEntries.forEach(([k, m], idx) => {
          newOpts[k] = { ...m, text: list[idx + 1] || m.text };
        });
        finalRes = {
          ...res,
          question: { ...res.question, question_text: list[0] || res.question.question_text, options: newOpts },
        };
      } catch {
        finalRes = res;
      }
    }
    setDiagData(finalRes);
    setDiagFeedback(null);
    setMode('diagnostic');
    onMascotSpeak?.(finalRes.question.question_text, 'friendly');
    await speakText(finalRes.question.question_text, language);
  };

  const handleDiagAnswer = async (optId) => {
    const res = await adaptiveApi.submitAdaptiveAnswer(profileId, {
      subject_code: subject,
      question_hash: diagData.question.question_hash,
      selected_option_id: optId,
      correct_option_id: diagData.question.correct_option_id,
      options_meta: diagData.question.options,
    });
    let finalRes = res;
    if (language !== 'en' && res?.voice_feedback) {
      try {
        const tr = await adaptiveApi.translateBatch([res.voice_feedback], language);
        finalRes = { ...res, voice_feedback: tr?.translations?.[0] || res.voice_feedback };
      } catch {
        finalRes = res;
      }
    }
    setDiagFeedback(finalRes);
    onMascotSpeak?.(finalRes.voice_feedback, finalRes.is_correct ? 'celebrating' : 'patient');
    await speakText(finalRes.voice_feedback, language);
    await loadHub();
  };

  const startLessonQuiz = async (lesson) => {
    const res = await adaptiveApi.getLessonQuiz(profileId, lesson.lesson_id, subject);
    setQuizData(res);
    setQuizIdx(0);
    setQuizScore(0);
    setQuizFeedback(null);
    setMode('quiz');
    if (res.questions?.[0]) {
      await speakText(res.questions[0].question_text, language);
    }
  };

  const handleQuizOption = async (optId, isMilestone = false) => {
    const q = quizData.questions[quizIdx];
    const meta = q.options[optId];
    const isCorrect = Boolean(meta?.is_correct);
    const nextScore = isCorrect ? quizScore + 1 : quizScore;
    setQuizScore(nextScore);
    setQuizFeedback(meta?.voice_feedback || (isCorrect ? 'Correct!' : 'Good try!'));
    await speakText(meta?.voice_feedback || '', language);

    if (quizIdx + 1 < quizData.questions.length) {
      setTimeout(() => {
        setQuizIdx(quizIdx + 1);
        setQuizFeedback(null);
      }, 900);
    } else {
      if (isMilestone) {
        const res = await adaptiveApi.submitMilestoneExam(profileId, {
          subject_code: subject,
          score: nextScore,
          total_questions: quizData.questions.length,
          recap_viewed: Boolean(recapData),
        });
        if (res.passed && res.certificate) {
          setCertData(res.certificate);
          setMode('certificate');
          onMascotSpeak?.('Congratulations! You passed the 30-question milestone and earned your certificate!', 'celebrating');
        } else {
          setMode('hub');
          onMascotSpeak?.(`You scored ${nextScore}/30. Let us do a quick recap and try again!`, 'encouraging');
        }
      } else {
        await adaptiveApi.submitLessonQuiz(profileId, {
          subject_code: subject,
          lesson_id: activeLesson.lesson_id,
          score: nextScore,
          total_questions: quizData.questions.length,
        });
        setMode('hub');
        await loadHub();
        onMascotSpeak?.(`Great job! You scored ${nextScore}/${quizData.questions.length} and kept your streak alive!`, 'celebrating');
      }
    }
  };

  const openRecap = async () => {
    const res = await adaptiveApi.getRecap(profileId, subject);
    if (language !== 'en' && res?.recap_cards?.length) {
      try {
        const texts = res.recap_cards.flatMap((c) => [c.title || '', c.recap_summary || '']);
        const tr = await adaptiveApi.translateBatch(texts, language);
        const list = tr?.translations || texts;
        res.recap_cards = res.recap_cards.map((c, idx) => ({
          ...c,
          title: list[idx * 2] || c.title,
          recap_summary: list[idx * 2 + 1] || c.recap_summary,
        }));
      } catch {
        // keep original
      }
    }
    setRecapData(res);
    setMode('recap');
  };

  const startMilestoneExam = async () => {
    const res = await adaptiveApi.getMilestoneExam(profileId, subject);
    setQuizData(res);
    setQuizIdx(0);
    setQuizScore(0);
    setQuizFeedback(null);
    setMode('milestone');
  };

  return (
    <div className="space-y-5">
      {/* Subject Selector (Strictly Filtered to Chosen Subjects) */}
      <div className="flex flex-wrap items-center gap-2">
        {visibleSubjects.map((s) => (
          <button
            key={s.code}
            onClick={() => {
              setSubject(s.code);
              setMode('hub');
            }}
            className={`rounded-2xl px-4 py-2.5 text-sm font-bold transition ${
              subject === s.code ? 'bg-teal-700 text-white shadow' : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {s.label?.[language] || s.label?.en || s.code}
          </button>
        ))}
      </div>

      {/* Hub View */}
      {mode === 'hub' && lessonsData && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-teal-200 bg-teal-50 p-4">
            <div>
              <p className="text-xs font-bold uppercase text-teal-700">{t(language, 'currentAdaptiveTier')}</p>
              <p className="text-lg font-extrabold text-teal-950">{lessonsData.current_tier} • {lessonsData.completed_lessons.length}/9 {t(language, 'lessonsDone')}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={startDiagnostic} className="rounded-2xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-700">
                {t(language, 'takePlacementQuiz')}
              </button>
              <button onClick={openRecap} className="inline-flex items-center gap-1 rounded-2xl bg-amber-400 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-300">
                <RotateCcw className="h-4 w-4" /> {t(language, 'quickRecap')}
              </button>
              <button onClick={startMilestoneExam} className="inline-flex items-center gap-1 rounded-2xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800">
                <Award className="h-4 w-4" /> {t(language, 'milestoneExam')}
              </button>
              {certData && (
                <button onClick={() => setMode('certificate')} className="rounded-2xl bg-purple-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-purple-800">
                  {t(language, 'viewCertificate')}
                </button>
              )}
            </div>
          </div>

          <HamsterClassroom
            profileId={profileId}
            subject={subject}
            language={language}
            lessons={ageCurriculum[subject] || SYLLABUS[subject] || lessonsData.lessons}
            completedLessons={lessonsData.completed_lessons}
            onLessonCompleted={loadHub}
            onOpenRecap={openRecap}
            onOpenMilestone={startMilestoneExam}
          />
        </div>
      )}

      {/* Diagnostic View */}
      {mode === 'diagnostic' && diagData && (
        <div className="rounded-3xl border border-indigo-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase text-indigo-700">{t(language, 'adaptivePlacement')} • {t(language, 'tierLabel')}: {diagData.current_tier}</span>
            <button onClick={() => setMode('hub')} className="text-xs font-bold text-slate-500 hover:underline">{t(language, 'backLabel')}</button>
          </div>
          <h3 className={`text-lg font-extrabold text-slate-900 rounded-xl p-2 ${highlightedOpt === 'QUESTION' ? 'bg-amber-100' : ''}`}>{diagData.question.question_text}</h3>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => narrateQuestionAndOptions(diagData.question.question_text, diagData.question.options)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-300 px-3 py-1.5 text-xs font-bold text-slate-950"
            >
              <Volume2 className="h-3.5 w-3.5" /> {t(language, 'replayQuestionOptions')}
            </button>
            <button
              onClick={() => handleVoiceAnswer(diagData.question.options, handleDiagAnswer)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-white ${listeningAns ? 'animate-pulse bg-rose-600' : 'bg-emerald-600'}`}
            >
              <Mic className="h-3.5 w-3.5" /> {listeningAns ? t(language, 'listening') : t(language, 'speakAnswer')}
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {Object.entries(diagData.question.options).map(([optId, meta]) => (
              <button
                key={optId}
                onClick={() => handleDiagAnswer(optId)}
                className={`rounded-2xl border p-3 text-left text-sm font-bold transition ${
                  highlightedOpt === optId
                    ? 'border-amber-500 bg-amber-100 text-slate-950 ring-2 ring-amber-300'
                    : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-indigo-50 hover:border-indigo-300'
                }`}
              >
                {optId}. {meta.text}
              </button>
            ))}
          </div>
          {diagFeedback && (
            <div className={`rounded-2xl p-4 text-sm font-bold ${diagFeedback.is_correct ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-900'}`}>
              <p>{diagFeedback.voice_feedback}</p>
              <button onClick={startDiagnostic} className="mt-3 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white">
                Next Unseen Question →
              </button>
            </div>
          )}
        </div>
      )}

      {/* Talking-Tom Style Full-Stage Lesson Player with Candy-Crush Level Background */}
      {mode === 'lesson' && activeLesson && (
        <div className={`rounded-3xl border-2 bg-gradient-to-br p-6 shadow-md space-y-5 ${LEVEL_BACKGROUNDS[activeLesson.level] || LEVEL_BACKGROUNDS.LEVEL_1}`}>
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1 text-xs font-extrabold uppercase text-teal-800">
              <BookOpen className="h-4 w-4" /> {activeLesson.level} • Lesson {activeLesson.sequence}
            </span>
            <button onClick={() => setMode('hub')} className="text-xs font-bold text-slate-600 hover:underline">Back to Level Map</button>
          </div>

          <div className="flex flex-col items-center text-center">
            <FluentMascot size={140} speaking />
            <h3 className="mt-3 text-2xl font-black text-slate-900">{activeLesson.title}</h3>
            <p className="mt-1 text-sm font-bold text-teal-800">{activeLesson.real_world_scenario}</p>
          </div>

          <ul className="space-y-2 rounded-2xl bg-white/85 p-4 text-sm text-slate-800 shadow-sm">
            {activeLesson.teaching_steps.map((step, i) => (
              <li key={i} className="font-semibold">• {step}</li>
            ))}
          </ul>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              onClick={() => speakText(activeLesson.teaching_steps.join(' '), language)}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-amber-400 px-5 py-3 text-xs font-extrabold text-slate-950 shadow-sm"
            >
              <Volume2 className="h-4 w-4" /> Listen to Hamster
            </button>
            <button
              onClick={() => startLessonQuiz(activeLesson)}
              className="rounded-2xl bg-emerald-600 px-6 py-3 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700"
            >
              Done! Start 5-Question Quiz →
            </button>
          </div>
        </div>
      )}

      {/* 5-Question Quiz or 30-Question Milestone Exam */}
      {(mode === 'quiz' || mode === 'milestone') && quizData && quizData.questions?.[quizIdx] && (
        <div className="rounded-3xl border border-emerald-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase text-emerald-700">
              {mode === 'milestone' ? '30-Question Milestone Exam' : '5-Question Lesson Quiz'} • Question {quizIdx + 1} / {quizData.questions.length}
            </span>
            <span className="text-xs font-bold text-slate-600">Score: {quizScore}</span>
          </div>
          <h3 className={`text-lg font-extrabold text-slate-900 rounded-xl p-2 ${highlightedOpt === 'QUESTION' ? 'bg-amber-100' : ''}`}>{quizData.questions[quizIdx].question_text}</h3>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => narrateQuestionAndOptions(quizData.questions[quizIdx].question_text, quizData.questions[quizIdx].options)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-300 px-3 py-1.5 text-xs font-bold text-slate-950"
            >
              <Volume2 className="h-3.5 w-3.5" /> Replay Question & Options
            </button>
            <button
              onClick={() => handleVoiceAnswer(quizData.questions[quizIdx].options, (optId) => handleQuizOption(optId, mode === 'milestone'))}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-white ${listeningAns ? 'animate-pulse bg-rose-600' : 'bg-emerald-600'}`}
            >
              <Mic className="h-3.5 w-3.5" /> {listeningAns ? 'Listening...' : 'Speak Answer'}
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {Object.entries(quizData.questions[quizIdx].options).map(([optId, meta]) => (
              <button
                key={optId}
                onClick={() => handleQuizOption(optId, mode === 'milestone')}
                className={`rounded-2xl border p-3 text-left text-sm font-bold transition ${
                  highlightedOpt === optId
                    ? 'border-amber-500 bg-amber-100 text-slate-950 ring-2 ring-amber-300'
                    : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-emerald-50 hover:border-emerald-300'
                }`}
              >
                {optId}. {meta.text}
              </button>
            ))}
          </div>
          {quizFeedback && <p className="rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-900">{quizFeedback}</p>}
        </div>
      )}

      {/* Quick Recap View */}
      {mode === 'recap' && recapData && (
        <div className="rounded-3xl border border-amber-300 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-extrabold text-slate-900">Quick Recap Before 30-Question Exam</h3>
            <button onClick={() => setMode('hub')} className="text-xs font-bold text-slate-500 hover:underline">Back</button>
          </div>
          <div className="grid gap-2 md:grid-cols-2">
            {recapData.recap_items.map((item) => (
              <div key={item.lesson_id} className="rounded-2xl border border-slate-200 bg-amber-50 p-3">
                <p className="text-xs font-extrabold text-slate-900">{item.sequence}. {item.title}</p>
                <p className="mt-1 text-xs text-slate-700">{item.recap_takeaway}</p>
              </div>
            ))}
          </div>
          <button onClick={startMilestoneExam} className="rounded-2xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-800">
            Ready! Start 30-Question Milestone Exam →
          </button>
        </div>
      )}

      {/* Printable Certificate View */}
      {mode === 'certificate' && certData && (
        <div className="rounded-3xl border-4 border-amber-400 bg-gradient-to-br from-amber-50 to-white p-8 text-center shadow-md space-y-3">
          <Award className="mx-auto h-12 w-12 text-amber-500" />
          <p className="text-xs font-extrabold uppercase tracking-widest text-teal-700">Adult Literacy Program • Certificate of Completion</p>
          <h2 className="text-2xl font-black text-slate-900">{certData.learner_name}</h2>
          <p className="text-sm font-semibold text-slate-700">
            Has successfully completed <strong>{certData.subject_code}</strong> ({certData.tier_achieved}) with a score of{' '}
            <strong>{certData.score}/{certData.total_questions}</strong>.
          </p>
          <p className="text-xs text-slate-500">Certificate ID: {certData.certificate_id}</p>
          <div className="pt-2 flex justify-center gap-3">
            <button onClick={() => window.print()} className="rounded-2xl bg-teal-700 px-5 py-2.5 text-xs font-bold text-white">
              Print Certificate
            </button>
            <button onClick={() => setMode('hub')} className="rounded-2xl border border-slate-300 px-5 py-2.5 text-xs font-bold text-slate-700">
              Back
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
