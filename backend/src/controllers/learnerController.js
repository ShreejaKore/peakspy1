const prisma = require('../config/db');
const { evaluateStreak } = require('../engines/streakEngine');
const { generateSubjectRecommendations } = require('../engines/recommendationEngine');
const { generateTimetable } = require('../engines/pastGen');

// --- Helper: Profile Lookup ---
async function findLearnerProfileByUserId(userId) {
  return prisma.learnerProfile.findUnique({
    where: { userId },
    include: {
      user: true,
      streakLog: true,
      milestones: true
    }
  });
}

// --- Controller: Get My Profile ---
async function getMyProfile(req, res, next) {
  try {
    const profile = await findLearnerProfileByUserId(req.user.id);
    if (!profile) {
      return res.status(404).json({ status: 'error', message: 'Learner profile not found' });
    }

    let updatedStreakLog = profile.streakLog;
    if (profile.streakLog) {
      const evaluation = evaluateStreak(profile.streakLog, new Date());
      updatedStreakLog = await prisma.streakLog.update({
        where: { id: profile.streakLog.id },
        data: {
          currentStreak: evaluation.currentStreak,
          maxStreak: evaluation.maxStreak,
          graceTokensRemaining: evaluation.graceTokensRemaining,
          graceWindowStart: evaluation.graceWindowStart,
          milestoneBadges: evaluation.milestoneBadges
        }
      });
    }

    const { picturePinHash, passwordHash, ...safeUser } = profile.user;
    return res.status(200).json({
      status: 'success',
      profile: {
        ...profile,
        subjectLevels: JSON.parse(profile.subjectLevels || '{}'),
        selectedSubjects: JSON.parse(profile.selectedSubjects || '["LITERACY"]'),
        goalsAndInterests: JSON.parse(profile.goalsAndInterests || '{}'),
        user: safeUser,
        streakLog: updatedStreakLog
      }
    });
  } catch (error) {
    return next(error);
  }
}

// --- Controller: Update Preferences ---
async function updatePreferences(req, res, next) {
  try {
    const { preferredGuide, preferredLanguage } = req.body;
    const profile = await prisma.learnerProfile.findUnique({ where: { userId: req.user.id } });
    if (!profile) {
      return res.status(404).json({ status: 'error', message: 'Learner profile not found' });
    }

    const [updatedProfile, updatedUser] = await prisma.$transaction([
      prisma.learnerProfile.update({
        where: { id: profile.id },
        data: preferredGuide ? { preferredGuide } : {}
      }),
      prisma.user.update({
        where: { id: req.user.id },
        data: preferredLanguage ? { preferredLanguage } : {}
      })
    ]);

    const { picturePinHash, passwordHash, ...safeUser } = updatedUser;
    return res.status(200).json({
      status: 'success',
      profile: {
        ...updatedProfile,
        subjectLevels: JSON.parse(updatedProfile.subjectLevels || '{}'),
        selectedSubjects: JSON.parse(updatedProfile.selectedSubjects || '["LITERACY"]'),
        goalsAndInterests: JSON.parse(updatedProfile.goalsAndInterests || '{}'),
        user: safeUser
      }
    });
  } catch (error) {
    return next(error);
  }
}

// --- Controller: Save Learner Interests & Get Subject Recommendations ---
async function saveInterestsAndGetRecommendations(req, res, next) {
  try {
    const { goalsAndInterests, initialAssessmentAnswers } = req.body;
    const profile = await prisma.learnerProfile.findUnique({ where: { userId: req.user.id } });
    if (!profile) {
      return res.status(404).json({ status: 'error', message: 'Learner profile not found' });
    }

    // Tally assessment score by subject if answers are provided
    const scores = { LITERACY: 0, NUMERACY: 0, DIGITAL: 0 };
    if (Array.isArray(initialAssessmentAnswers)) {
      initialAssessmentAnswers.forEach((item) => {
        const code = item.subjectCode || 'LITERACY';
        if (item.isCorrect || item.answer === true) {
          scores[code] = (scores[code] || 0) + 1;
        }
      });
    }

    const recommendations = generateSubjectRecommendations({
      goalsAndInterests: goalsAndInterests || {},
      assessmentScores: scores
    });

    const updatedProfile = await prisma.learnerProfile.update({
      where: { id: profile.id },
      data: {
        goalsAndInterests: JSON.stringify(goalsAndInterests || {})
      }
    });

    return res.status(200).json({
      status: 'success',
      goalsAndInterests: JSON.parse(updatedProfile.goalsAndInterests),
      assessmentScores: scores,
      recommendations
    });
  } catch (error) {
    return next(error);
  }
}

// --- Controller: Select Preferred Subjects ---
async function selectSubjects(req, res, next) {
  try {
    const { selectedSubjects } = req.body;
    if (!Array.isArray(selectedSubjects) || selectedSubjects.length === 0) {
      return res.status(400).json({ status: 'error', message: 'selectedSubjects must be a non-empty array' });
    }

    const profile = await prisma.learnerProfile.findUnique({ where: { userId: req.user.id } });
    if (!profile) {
      return res.status(404).json({ status: 'error', message: 'Learner profile not found' });
    }

    const updatedProfile = await prisma.learnerProfile.update({
      where: { id: profile.id },
      data: {
        selectedSubjects: JSON.stringify(selectedSubjects)
      }
    });

    return res.status(200).json({
      status: 'success',
      selectedSubjects: JSON.parse(updatedProfile.selectedSubjects)
    });
  } catch (error) {
    return next(error);
  }
}

// --- Controller: Subject-Wise Placement Assessment ---
async function submitSubjectPlacement(req, res, next) {
  try {
    const { subjectCode, answers } = req.body;
    if (!subjectCode || !Array.isArray(answers)) {
      return res.status(400).json({ status: 'error', message: 'subjectCode and answers array are required' });
    }

    const profile = await prisma.learnerProfile.findUnique({ where: { userId: req.user.id } });
    if (!profile) {
      return res.status(404).json({ status: 'error', message: 'Learner profile not found' });
    }

    // Score evaluation
    const score = answers.filter((a) => a === true || a === 1 || a?.isCorrect === true).length;
    let startingLevel = 'LEVEL_1';
    if (score >= 4) {
      startingLevel = 'LEVEL_3';
    } else if (score >= 2) {
      startingLevel = 'LEVEL_2';
    }

    let existingLevels = {};
    try {
      existingLevels = JSON.parse(profile.subjectLevels || '{}');
    } catch (e) {
      existingLevels = {};
    }

    existingLevels[subjectCode] = startingLevel;

    // Also update baselineLevel summary for general reporting
    const generalBaseline = startingLevel === 'LEVEL_1' ? 'LEVEL_1_BEGINNER' : (startingLevel === 'LEVEL_2' ? 'LEVEL_2_FOUNDATIONAL' : 'LEVEL_3_ADVANCED');

    const updatedProfile = await prisma.learnerProfile.update({
      where: { id: profile.id },
      data: {
        subjectLevels: JSON.stringify(existingLevels),
        baselineLevel: generalBaseline
      }
    });

    return res.status(200).json({
      status: 'success',
      subjectCode,
      score,
      startingLevel,
      subjectLevels: JSON.parse(updatedProfile.subjectLevels)
    });
  } catch (error) {
    return next(error);
  }
}

// --- Controller: Get Age-Context Motivation Vignette ---
async function getMotivation(req, res, next) {
  try {
    const profile = await prisma.learnerProfile.findUnique({ where: { userId: req.user.id } });
    if (!profile) {
      return res.status(404).json({ status: 'error', message: 'Learner profile not found' });
    }

    const cohort = profile.age >= 56 ? '56+' : (profile.age >= 36 ? '36-55' : '18-35');

    const templates = await prisma.motivationTemplate.findMany({
      where: { ageCohort: cohort }
    });

    return res.status(200).json({
      status: 'success',
      ageCohort: cohort,
      templates
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getMyProfile,
  updatePreferences,
  saveInterestsAndGetRecommendations,
  selectSubjects,
  submitSubjectPlacement,
  getMotivation
};
