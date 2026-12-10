// Calculates Dropout Risk Index (DRI) and high risk status based on attendance, mastery, and consistency
function calculateDRI({ attendedSessions, totalSessions, consecutiveAbsences, achievedMilestones, expectedMilestones, currentStreak }) {
  // Normalize attendance ratio with safe fallback
  const total = typeof totalSessions === 'number' && totalSessions > 0 ? totalSessions : 0;
  const attended = typeof attendedSessions === 'number' ? Math.max(0, attendedSessions) : 0;
  const attendanceRatio = total > 0 ? Math.min(1, attended / total) : 1;

  // Calculate absence penalty scaled over 5 consecutive missed sessions
  const absences = typeof consecutiveAbsences === 'number' ? Math.max(0, consecutiveAbsences) : 0;
  const absencePenalty = Math.min(1, absences / 5);

  // Normalize milestone mastery ratio
  const expected = typeof expectedMilestones === 'number' && expectedMilestones > 0 ? expectedMilestones : 0;
  const achieved = typeof achievedMilestones === 'number' ? Math.max(0, achievedMilestones) : 0;
  const masteryRatio = expected > 0 ? Math.min(1, achieved / expected) : 1;

  // Normalize current streak capped at 7 days
  const streak = typeof currentStreak === 'number' ? Math.max(0, currentStreak) : 0;
  const streakScore = Math.min(streak, 7) / 7;

  // Compute weighted Dropout Risk Index (DRI)
  const rawDRI = (0.45 * (1 - attendanceRatio)) +
                 (0.30 * absencePenalty) +
                 (0.15 * (1 - masteryRatio)) +
                 (0.10 * (1 - streakScore));

  // Clamp DRI between 0 and 1, rounded to 2 decimal places
  const clampedDRI = Math.max(0, Math.min(1, rawDRI));
  const driScore = Number(clampedDRI.toFixed(2));

  return {
    driScore,
    isHighRisk: driScore >= 0.65
  };
}

module.exports = {
  calculateDRI
};
