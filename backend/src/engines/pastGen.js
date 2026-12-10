// Weight assignments per subject
const SUBJECT_WEIGHTS = {
  LITERACY: 0.40,
  NUMERACY: 0.35,
  DIGITAL: 0.25
};

// Available slot time ranges per slot preference
const SLOT_WINDOWS = {
  MORNING: [
    { start: '07:00', end: '07:45' },
    { start: '08:00', end: '08:45' }
  ],
  AFTERNOON: [
    { start: '13:30', end: '14:15' },
    { start: '14:30', end: '15:15' }
  ],
  EVENING: [
    { start: '18:30', end: '19:15' },
    { start: '19:30', end: '20:15' }
  ]
};

// Days of the week in planning order
const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

// Generates personalized weekly timetable slots based on subjects, hours, and preferred time window
function generateTimetable({ selectedSubjects, weeklyHours, slotPreference }) {
  // Normalize subject list and default fallback
  const subjects = Array.isArray(selectedSubjects) && selectedSubjects.length > 0 ? selectedSubjects : ['LITERACY'];
  // Calculate total number of 45-minute slots from weekly allocated hours
  const totalSlots = Math.floor((weeklyHours || 0) / 0.75);

  // Return empty schedule if no slots can be scheduled
  if (totalSlots <= 0) {
    return [];
  }

  // Calculate sum of raw weights for chosen subjects
  const totalRawWeight = subjects.reduce((sum, subj) => sum + (SUBJECT_WEIGHTS[subj] || 0.2), 0);

  // Compute allocated slot count per subject using normalized weights
  let remainingSlots = totalSlots;
  const subjectAllocations = {};

  subjects.forEach((subj, idx) => {
    // Allocate proportional slots or remaining balance to last subject
    if (idx === subjects.length - 1) {
      subjectAllocations[subj] = remainingSlots;
    } else {
      const weight = (SUBJECT_WEIGHTS[subj] || 0.2) / totalRawWeight;
      const count = Math.min(remainingSlots, Math.round(totalSlots * weight));
      subjectAllocations[subj] = count;
      remainingSlots -= count;
    }
  });

  // Build subject queue in interleaved round-robin fashion
  const subjectQueue = [];
  const allocationCopy = { ...subjectAllocations };
  let added = true;
  while (added) {
    added = false;
    for (const subj of subjects) {
      if (allocationCopy[subj] > 0) {
        subjectQueue.push(subj);
        allocationCopy[subj]--;
        added = true;
      }
    }
  }

  // Choose time window templates for chosen preference
  const timeWindows = SLOT_WINDOWS[slotPreference] || SLOT_WINDOWS.MORNING;

  // Distribute slots across days (MON-SUN), max 2 sessions per day
  const schedule = [];
  let queueIdx = 0;
  let dayIdx = 0;

  // Track session counts per day index
  const dayUsage = new Array(DAYS.length).fill(0);

  while (queueIdx < subjectQueue.length && schedule.length < totalSlots) {
    const currentDay = DAYS[dayIdx % DAYS.length];
    const currentUsage = dayUsage[dayIdx % DAYS.length];

    // If day has capacity for another session
    if (currentUsage < 2) {
      const windowSlot = timeWindows[currentUsage] || timeWindows[0];
      schedule.push({
        dayOfWeek: currentDay,
        subjectCode: subjectQueue[queueIdx],
        startTime: windowSlot.start,
        endTime: windowSlot.end,
        durationMins: 45,
        isCompleted: false
      });
      dayUsage[dayIdx % DAYS.length]++;
      queueIdx++;
    }

    dayIdx++;
  }

  return schedule;
}

module.exports = {
  generateTimetable
};
