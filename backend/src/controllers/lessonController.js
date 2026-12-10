const prisma = require('../config/db');
const { evaluateStreak } = require('../engines/streakEngine');

// --- Helper: Profile Lookup ---
async function getProfileByUserId(userId) {
  return prisma.learnerProfile.findUnique({
    where: { userId },
    include: { streakLog: true }
  });
}

// --- Controller: Get Lessons (Tailored by Subject Levels) ---
async function getLessons(req, res, next) {
  try {
    const profile = await getProfileByUserId(req.user.id);
    if (!profile) {
      return res.status(404).json({ status: 'error', message: 'Learner profile not found' });
    }

    let subjects = [];
    try {
      subjects = JSON.parse(profile.selectedSubjects || '["LITERACY"]');
    } catch (e) {
      subjects = ['LITERACY'];
    }

    let levelsMap = {};
    try {
      levelsMap = JSON.parse(profile.subjectLevels || '{}');
    } catch (e) {
      levelsMap = {};
    }

    // Build query conditions per subject to match the learner's starting level for each chosen subject
    const subjectConditions = subjects.map((subj) => ({
      subjectCode: subj,
      level: levelsMap[subj] || 'LEVEL_1'
    }));

    const lessons = await prisma.lesson.findMany({
      where: subjectConditions.length > 0 ? { OR: subjectConditions } : undefined,
      orderBy: [{ subjectCode: 'asc' }, { sequenceOrder: 'asc' }],
      include: {
        quizAttempts: {
          where: { profileId: profile.id },
          orderBy: { completedAt: 'desc' },
          take: 1
        }
      }
    });

    const formattedLessons = lessons.map((lesson) => {
      const latestAttempt = lesson.quizAttempts[0] || null;
      const { quizAttempts, ...rest } = lesson;
      return {
        ...rest,
        latestAttempt
      };
    });

    return res.status(200).json({
      status: 'success',
      selectedSubjects: subjects,
      subjectLevels: levelsMap,
      totalLessons: formattedLessons.length,
      lessons: formattedLessons
    });
  } catch (error) {
    return next(error);
  }
}

// --- Controller: Get Lesson Quiz ---
async function getLessonQuiz(req, res, next) {
  try {
    const { lessonId } = req.params;

    const questions = await prisma.quizQuestion.findMany({
      where: {
        lessonId,
        isCheckpoint: false
      },
      take: 5
    });

    const safeQuestions = questions.map((q) => {
      let parsedOptions = [];
      try {
        parsedOptions = JSON.parse(q.optionsJson);
      } catch (e) {
        parsedOptions = [];
      }

      const { correctOptionId, optionsJson, ...safeQ } = q;
      return {
        ...safeQ,
        options: parsedOptions
      };
    });

    return res.status(200).json({
      status: 'success',
      totalQuestions: safeQuestions.length,
      questions: safeQuestions
    });
  } catch (error) {
    return next(error);
  }
}

// --- Controller: Submit Lesson Quiz ---
async function submitLessonQuiz(req, res, next) {
  try {
    const { lessonId } = req.params;
    const { answers } = req.body;

    if (!Array.isArray(answers)) {
      return res.status(400).json({ status: 'error', message: 'answers must be an array' });
    }

    const profile = await getProfileByUserId(req.user.id);
    if (!profile) {
      return res.status(404).json({ status: 'error', message: 'Learner profile not found' });
    }

    const lesson = await prisma.lesson.findUnique({ where: { id: lessonId } });

    const questions = await prisma.quizQuestion.findMany({
      where: {
        lessonId,
        isCheckpoint: false
      }
    });

    const questionMap = new Map();
    questions.forEach((q) => questionMap.set(q.id, q.correctOptionId));

    let score = 0;
    answers.forEach((ans) => {
      if (questionMap.has(ans.questionId) && questionMap.get(ans.questionId) === ans.selectedOptionId) {
        score++;
      }
    });

    const evaluated = evaluateStreak(profile.streakLog, new Date());

    const [attempt, updatedStreak] = await prisma.$transaction([
      prisma.quizAttempt.create({
        data: {
          profileId: profile.id,
          lessonId,
          subjectCode: lesson ? lesson.subjectCode : undefined,
          score,
          totalQuestions: 5,
          recapViewed: false
        }
      }),
      prisma.streakLog.upsert({
        where: { profileId: profile.id },
        update: {
          currentStreak: evaluated.currentStreak,
          maxStreak: evaluated.maxStreak,
          lastActiveDate: evaluated.lastActiveDate,
          graceTokensRemaining: evaluated.graceTokensRemaining,
          graceWindowStart: evaluated.graceWindowStart,
          milestoneBadges: evaluated.milestoneBadges
        },
        create: {
          profileId: profile.id,
          currentStreak: evaluated.currentStreak,
          maxStreak: evaluated.maxStreak,
          lastActiveDate: evaluated.lastActiveDate,
          graceTokensRemaining: evaluated.graceTokensRemaining,
          graceWindowStart: evaluated.graceWindowStart,
          milestoneBadges: evaluated.milestoneBadges
        }
      })
    ]);

    return res.status(200).json({
      status: 'success',
      score,
      totalQuestions: 5,
      attempt,
      streak: updatedStreak
    });
  } catch (error) {
    return next(error);
  }
}

// --- Controller: Get Checkpoint (30 Questions for 10 Lessons) ---
async function getCheckpoint(req, res, next) {
  try {
    const groupNumber = parseInt(req.params.groupNumber, 10);
    const subjectCode = req.query.subjectCode || 'LITERACY';

    if (isNaN(groupNumber)) {
      return res.status(400).json({ status: 'error', message: 'Invalid groupNumber parameter' });
    }

    const questions = await prisma.quizQuestion.findMany({
      where: {
        checkpointGroup: groupNumber,
        subjectCode,
        isCheckpoint: true
      },
      take: 30
    });

    const safeQuestions = questions.map((q) => {
      let parsedOptions = [];
      try {
        parsedOptions = JSON.parse(q.optionsJson);
      } catch (e) {
        parsedOptions = [];
      }

      const { correctOptionId, optionsJson, ...safeQ } = q;
      return {
        ...safeQ,
        options: parsedOptions
      };
    });

    const startSequence = (groupNumber - 1) * 10 + 1;
    const endSequence = groupNumber * 10;
    const lessons = await prisma.lesson.findMany({
      where: {
        subjectCode,
        sequenceOrder: {
          gte: startSequence,
          lte: endSequence
        }
      },
      select: {
        id: true,
        sequenceOrder: true,
        title: true,
        recapSummaryText: true
      },
      orderBy: { sequenceOrder: 'asc' },
      take: 10
    });

    return res.status(200).json({
      status: 'success',
      subjectCode,
      checkpointGroup: groupNumber,
      totalQuestions: safeQuestions.length,
      questions: safeQuestions,
      recapSummaries: lessons
    });
  } catch (error) {
    return next(error);
  }
}

// --- Controller: Submit Checkpoint ---
async function submitCheckpoint(req, res, next) {
  try {
    const groupNumber = parseInt(req.params.groupNumber, 10);
    const { answers, recapViewed, subjectCode } = req.body;

    if (isNaN(groupNumber)) {
      return res.status(400).json({ status: 'error', message: 'Invalid groupNumber parameter' });
    }

    if (!Array.isArray(answers)) {
      return res.status(400).json({ status: 'error', message: 'answers must be an array' });
    }

    const profile = await getProfileByUserId(req.user.id);
    if (!profile) {
      return res.status(404).json({ status: 'error', message: 'Learner profile not found' });
    }

    const currentSubject = subjectCode || 'LITERACY';

    const questions = await prisma.quizQuestion.findMany({
      where: {
        checkpointGroup: groupNumber,
        subjectCode: currentSubject,
        isCheckpoint: true
      }
    });

    const questionMap = new Map();
    questions.forEach((q) => questionMap.set(q.id, q.correctOptionId));

    let score = 0;
    answers.forEach((ans) => {
      if (questionMap.has(ans.questionId) && questionMap.get(ans.questionId) === ans.selectedOptionId) {
        score++;
      }
    });

    const passed = score >= 21;

    const result = await prisma.$transaction(async (tx) => {
      const attempt = await tx.quizAttempt.create({
        data: {
          profileId: profile.id,
          subjectCode: currentSubject,
          checkpointGroup: groupNumber,
          score,
          totalQuestions: 30,
          recapViewed: Boolean(recapViewed)
        }
      });

      let milestone = null;
      if (passed) {
        milestone = await tx.competencyMilestone.create({
          data: {
            profileId: profile.id,
            category: `${currentSubject}_CHECKPOINT_GROUP_${groupNumber}_PASSED`,
            isAchieved: true,
            achievedDate: new Date()
          }
        });
      }

      return { attempt, milestone };
    });

    return res.status(200).json({
      status: 'success',
      subjectCode: currentSubject,
      score,
      totalQuestions: 30,
      passed,
      attempt: result.attempt,
      milestone: result.milestone
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getLessons,
  getLessonQuiz,
  submitLessonQuiz,
  getCheckpoint,
  submitCheckpoint
};
