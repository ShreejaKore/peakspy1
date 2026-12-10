const prisma = require('../config/db');
const { calculateDRI } = require('../engines/driMonitor');

// --- Helper: Compute Learner DRI Metrics ---
function computeLearnerMetrics(learner) {
  const attendanceLogs = learner.attendanceLogs || [];
  const totalSessions = attendanceLogs.length;
  const attendedSessions = attendanceLogs.filter((log) => log.status === 'PRESENT').length;

  let consecutiveAbsences = 0;
  const sortedLogs = [...attendanceLogs].sort((a, b) => new Date(b.sessionDate) - new Date(a.sessionDate));
  for (const log of sortedLogs) {
    if (log.status === 'ABSENT') {
      consecutiveAbsences++;
    } else {
      break;
    }
  }

  const milestones = learner.milestones || [];
  const achievedMilestones = milestones.filter((m) => m.isAchieved).length;
  const expectedMilestones = Math.max(milestones.length, 5);

  const currentStreak = learner.streakLog ? learner.streakLog.currentStreak : 0;

  const driResult = calculateDRI({
    attendedSessions,
    totalSessions,
    consecutiveAbsences,
    achievedMilestones,
    expectedMilestones,
    currentStreak
  });

  const quizAttempts = learner.quizAttempts || [];
  const avgQuizScore = quizAttempts.length > 0
    ? (quizAttempts.reduce((acc, curr) => acc + (curr.score / (curr.totalQuestions || 5)), 0) / quizAttempts.length) * 100
    : 0;

  const attendanceRate = totalSessions > 0 ? (attendedSessions / totalSessions) * 100 : 100;

  return {
    ...driResult,
    totalSessions,
    attendedSessions,
    consecutiveAbsences,
    attendanceRate: Number(attendanceRate.toFixed(1)),
    avgQuizScore: Number(avgQuizScore.toFixed(1)),
    achievedMilestones
  };
}

// --- Controller: Get Dashboard ---
async function getDashboard(req, res, next) {
  try {
    const learners = await prisma.learnerProfile.findMany({
      include: {
        user: { select: { id: true, phoneNumber: true, preferredLanguage: true, role: true } },
        attendanceLogs: true,
        quizAttempts: true,
        streakLog: true,
        milestones: true
      }
    });

    let totalAttendanceRateSum = 0;
    let totalQuizMasterySum = 0;
    let highRiskCount = 0;

    const enrichedLearners = learners.map((learner) => {
      const metrics = computeLearnerMetrics(learner);
      totalAttendanceRateSum += metrics.attendanceRate;
      totalQuizMasterySum += metrics.avgQuizScore;
      if (metrics.isHighRisk) {
        highRiskCount++;
      }

      return {
        id: learner.id,
        userId: learner.userId,
        fullName: learner.fullName,
        age: learner.age,
        villageName: learner.villageName,
        baselineLevel: learner.baselineLevel,
        user: learner.user,
        streak: learner.streakLog ? learner.streakLog.currentStreak : 0,
        metrics
      };
    });

    const totalLearners = learners.length;
    const overallAttendanceRate = totalLearners > 0 ? Number((totalAttendanceRateSum / totalLearners).toFixed(1)) : 0;
    const avgQuizMastery = totalLearners > 0 ? Number((totalQuizMasterySum / totalLearners).toFixed(1)) : 0;

    return res.status(200).json({
      status: 'success',
      kpis: {
        totalLearners,
        overallAttendanceRate,
        avgQuizMastery,
        highRiskCount
      },
      learners: enrichedLearners
    });
  } catch (error) {
    return next(error);
  }
}

// --- Controller: Record Attendance ---
async function recordAttendance(req, res, next) {
  try {
    const { attendanceRecords, sessionDate } = req.body;
    const records = Array.isArray(attendanceRecords) ? attendanceRecords : (Array.isArray(req.body) ? req.body : []);

    if (!Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ status: 'error', message: 'attendanceRecords array is required' });
    }

    const date = sessionDate ? new Date(sessionDate) : new Date();

    await prisma.$transaction(
      records.map((rec) =>
        prisma.attendanceLog.create({
          data: {
            profileId: rec.profileId,
            markedById: req.user.id,
            sessionDate: date,
            status: rec.status || 'PRESENT',
            remarks: rec.remarks || null
          }
        })
      )
    );

    const affectedProfileIds = [...new Set(records.map((r) => r.profileId))];
    const updatedProfiles = await prisma.learnerProfile.findMany({
      where: { id: { in: affectedProfileIds } },
      include: {
        attendanceLogs: true,
        quizAttempts: true,
        streakLog: true,
        milestones: true
      }
    });

    const updatedLearners = updatedProfiles.map((p) => {
      const metrics = computeLearnerMetrics(p);
      return {
        profileId: p.id,
        fullName: p.fullName,
        driScore: metrics.driScore,
        isHighRisk: metrics.isHighRisk,
        attendanceRate: metrics.attendanceRate
      };
    });

    return res.status(200).json({
      status: 'success',
      updatedCount: records.length,
      updatedLearners
    });
  } catch (error) {
    return next(error);
  }
}

// --- Controller: Certify Milestone ---
async function certifyMilestone(req, res, next) {
  try {
    const { profileId, category } = req.params;

    const existingMilestone = await prisma.competencyMilestone.findFirst({
      where: { profileId, category }
    });

    let milestone;
    if (existingMilestone) {
      milestone = await prisma.competencyMilestone.update({
        where: { id: existingMilestone.id },
        data: {
          isAchieved: true,
          certifiedById: req.user.id,
          achievedDate: new Date()
        }
      });
    } else {
      milestone = await prisma.competencyMilestone.create({
        data: {
          profileId,
          category,
          isAchieved: true,
          certifiedById: req.user.id,
          achievedDate: new Date()
        }
      });
    }

    return res.status(200).json({
      status: 'success',
      milestone
    });
  } catch (error) {
    return next(error);
  }
}

// --- Controller: Export Cohort CSV ---
async function exportCohortCsv(req, res, next) {
  try {
    const learners = await prisma.learnerProfile.findMany({
      include: {
        user: true,
        attendanceLogs: true,
        quizAttempts: true,
        streakLog: true,
        milestones: true
      }
    });

    const headers = [
      'Profile ID',
      'Full Name',
      'Phone Number',
      'Village',
      'Age',
      'Language',
      'Baseline Level',
      'Current Streak',
      'Attendance Rate (%)',
      'Avg Quiz Mastery (%)',
      'Milestones Achieved',
      'DRI Score',
      'High Risk'
    ];

    const rows = learners.map((learner) => {
      const metrics = computeLearnerMetrics(learner);
      return [
        `"${learner.id}"`,
        `"${learner.fullName.replace(/"/g, '""')}"`,
        `"${learner.user ? learner.user.phoneNumber : ''}"`,
        `"${learner.villageName.replace(/"/g, '""')}"`,
        learner.age,
        `"${learner.user ? learner.user.preferredLanguage : ''}"`,
        `"${learner.baselineLevel}"`,
        learner.streakLog ? learner.streakLog.currentStreak : 0,
        metrics.attendanceRate,
        metrics.avgQuizScore,
        metrics.achievedMilestones,
        metrics.driScore,
        metrics.isHighRisk ? 'YES' : 'NO'
      ].join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="cohort-report.csv"');
    return res.status(200).send(csvContent);
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getDashboard,
  recordAttendance,
  certifyMilestone,
  exportCohortCsv
};
