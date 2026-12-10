// Helper to convert date to start of UTC day timestamp
function getDayTimestamp(date) {
  const d = new Date(date);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

// Milestone streak badge definitions
const STREAK_BADGES = [
  { threshold: 21, badge: '21_DAY' },
  { threshold: 14, badge: '14_DAY' },
  { threshold: 7, badge: '7_DAY' }
];

// Evaluates streak consistency, rolling grace tokens, and badge milestones
function evaluateStreak(streakLog, activityDate = new Date()) {
  const now = new Date(activityDate);
  const nowDayMs = getDayTimestamp(now);

  // Initialize defaults from existing streak log
  let currentStreak = streakLog && typeof streakLog.currentStreak === 'number' ? streakLog.currentStreak : 0;
  let maxStreak = streakLog && typeof streakLog.maxStreak === 'number' ? streakLog.maxStreak : 0;
  let graceTokensRemaining = streakLog && typeof streakLog.graceTokensRemaining === 'number' ? streakLog.graceTokensRemaining : 2;
  let graceWindowStart = streakLog && streakLog.graceWindowStart ? new Date(streakLog.graceWindowStart) : new Date(now);

  // Parse existing badges
  let milestoneBadges = [];
  try {
    milestoneBadges = streakLog && streakLog.milestoneBadges ? JSON.parse(streakLog.milestoneBadges) : [];
  } catch (e) {
    milestoneBadges = [];
  }

  // Refresh 2 grace tokens if 14-day rolling window has elapsed
  const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;
  if (now.getTime() - graceWindowStart.getTime() >= fourteenDaysMs) {
    graceTokensRemaining = 2;
    graceWindowStart = new Date(now);
  }

  // If there is no previous recorded active date, start first streak
  if (!streakLog || !streakLog.lastActiveDate) {
    currentStreak = 1;
    maxStreak = Math.max(maxStreak, currentStreak);
    return {
      currentStreak,
      maxStreak,
      lastActiveDate: now,
      graceTokensRemaining,
      graceWindowStart,
      milestoneBadges: JSON.stringify(milestoneBadges)
    };
  }

  const lastDayMs = getDayTimestamp(streakLog.lastActiveDate);
  const oneDayMs = 24 * 60 * 60 * 1000;
  const dayDifference = Math.floor((nowDayMs - lastDayMs) / oneDayMs);

  // Activity occurred on same calendar day
  if (dayDifference <= 0) {
    return {
      currentStreak,
      maxStreak,
      lastActiveDate: now,
      graceTokensRemaining,
      graceWindowStart,
      milestoneBadges: JSON.stringify(milestoneBadges)
    };
  }

  // Activity occurred consecutively on next day
  if (dayDifference === 1) {
    currentStreak += 1;
  } else {
    // Calculate missed days between last activity and current
    const missedDays = dayDifference - 1;

    for (let i = 0; i < missedDays; i++) {
      if (graceTokensRemaining > 0) {
        // Use 1 grace token to freeze streak for the missed day
        graceTokensRemaining -= 1;
      } else {
        // Subtract 1 day for missed day without token instead of resetting to 0
        currentStreak = Math.max(0, currentStreak - 1);
      }
    }

    // Add current day activity to streak
    currentStreak += 1;
  }

  // Update max streak record
  maxStreak = Math.max(maxStreak, currentStreak);

  // Unlock eligible milestone badges
  for (const item of STREAK_BADGES) {
    if (currentStreak >= item.threshold && !milestoneBadges.includes(item.badge)) {
      milestoneBadges.push(item.badge);
    }
  }

  return {
    currentStreak,
    maxStreak,
    lastActiveDate: now,
    graceTokensRemaining,
    graceWindowStart,
    milestoneBadges: JSON.stringify(milestoneBadges)
  };
}

module.exports = {
  evaluateStreak
};
