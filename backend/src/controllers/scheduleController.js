const prisma = require('../config/db');
const { generateTimetable } = require('../engines/pastGen');
const { evaluateStreak } = require('../engines/streakEngine');

// --- Helper: Profile Lookup ---
async function getProfileByUserId(userId) {
  return prisma.learnerProfile.findUnique({
    where: { userId }
  });
}

// --- Controller: Get My Schedule ---
async function getMySchedule(req, res, next) {
  try {
    const profile = await getProfileByUserId(req.user.id);
    if (!profile) {
      return res.status(404).json({ status: 'error', message: 'Learner profile not found' });
    }

    const slots = await prisma.timetableSlot.findMany({
      where: { profileId: profile.id },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }]
    });

    const dayOrder = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
    const groupedSchedule = dayOrder.reduce((acc, day) => {
      acc[day] = [];
      return acc;
    }, {});

    slots.forEach((slot) => {
      const key = slot.dayOfWeek.toUpperCase();
      if (!groupedSchedule[key]) {
        groupedSchedule[key] = [];
      }
      groupedSchedule[key].push(slot);
    });

    return res.status(200).json({
      status: 'success',
      totalSlots: slots.length,
      schedule: groupedSchedule
    });
  } catch (error) {
    return next(error);
  }
}

// --- Controller: Regenerate Schedule ---
async function regenerateSchedule(req, res, next) {
  try {
    const { selectedSubjects, weeklyHours, slotPreference } = req.body;
    const profile = await getProfileByUserId(req.user.id);
    if (!profile) {
      return res.status(404).json({ status: 'error', message: 'Learner profile not found' });
    }

    const subjects = selectedSubjects || JSON.parse(profile.selectedSubjects || '["LITERACY"]');
    const hours = typeof weeklyHours === 'number' ? weeklyHours : profile.weeklyHours;
    const preference = slotPreference || profile.slotPreference;

    const generatedSlots = generateTimetable({
      selectedSubjects: subjects,
      weeklyHours: hours,
      slotPreference: preference
    });

    const result = await prisma.$transaction(async (tx) => {
      await tx.learnerProfile.update({
        where: { id: profile.id },
        data: {
          selectedSubjects: JSON.stringify(subjects),
          weeklyHours: hours,
          slotPreference: preference
        }
      });

      await tx.timetableSlot.deleteMany({
        where: { profileId: profile.id }
      });

      if (generatedSlots.length > 0) {
        await tx.timetableSlot.createMany({
          data: generatedSlots.map((slot) => ({
            profileId: profile.id,
            dayOfWeek: slot.dayOfWeek,
            subjectCode: slot.subjectCode,
            startTime: slot.startTime,
            endTime: slot.endTime,
            durationMins: slot.durationMins || 45,
            isCompleted: false
          }))
        });
      }

      return tx.timetableSlot.findMany({
        where: { profileId: profile.id },
        orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }]
      });
    });

    return res.status(200).json({
      status: 'success',
      totalSlots: result.length,
      slots: result
    });
  } catch (error) {
    return next(error);
  }
}

// --- Controller: Complete Slot ---
async function completeSlot(req, res, next) {
  try {
    const { slotId } = req.params;
    const profile = await getProfileByUserId(req.user.id);
    if (!profile) {
      return res.status(404).json({ status: 'error', message: 'Learner profile not found' });
    }

    const slot = await prisma.timetableSlot.findFirst({
      where: { id: slotId, profileId: profile.id }
    });
    if (!slot) {
      return res.status(404).json({ status: 'error', message: 'Timetable slot not found' });
    }

    const existingStreak = await prisma.streakLog.findUnique({
      where: { profileId: profile.id }
    });

    const evaluated = evaluateStreak(existingStreak, new Date());

    const [updatedSlot, updatedStreak] = await prisma.$transaction([
      prisma.timetableSlot.update({
        where: { id: slot.id },
        data: { isCompleted: true }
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
      slot: updatedSlot,
      streak: updatedStreak
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getMySchedule,
  regenerateSchedule,
  completeSlot
};
