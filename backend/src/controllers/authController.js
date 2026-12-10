// Cryptographic hashing module
const bcrypt = require('bcryptjs');
// Token signing module
const jwt = require('jsonwebtoken');
// Database client instance
const prisma = require('../config/db');
// Timetable generator engine
const { generateTimetable } = require('../engines/pastGen');

// Fallback secret for JWT signing
const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret';

// Helper to generate standard authorization token
function generateToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
}

// Registers a new adult learner and creates profile, timetable, and streak records
async function registerLearner(req, res, next) {
  try {
    const {
      phoneNumber,
      fullName,
      age,
      ageCohort,
      occupationContext,
      preferredGuide,
      preferredLanguage,
      picturePin,
      selectedSubjects,
      weeklyHours,
      slotPreference,
      villageName
    } = req.body;

    // Validate required fields
    if (!phoneNumber || !fullName || !age || !ageCohort || !occupationContext || !preferredGuide || !preferredLanguage || !picturePin || !selectedSubjects || !weeklyHours || !slotPreference || !villageName) {
      return res.status(400).json({ status: 'error', message: 'Missing required registration fields' });
    }

    // Validate picturePin is an array of 4 items
    if (!Array.isArray(picturePin) || picturePin.length !== 4) {
      return res.status(400).json({ status: 'error', message: 'picturePin must be an array of 4 icon strings' });
    }

    // Check if phone number is already registered
    const existingUser = await prisma.user.findUnique({ where: { phoneNumber } });
    if (existingUser) {
      return res.status(409).json({ status: 'error', message: 'Phone number already registered' });
    }

    // Hash picture pin string
    const pinString = picturePin.join('-');
    const picturePinHash = await bcrypt.hash(pinString, 10);

    // Generate timetable schedule slots
    const generatedSlots = generateTimetable({
      selectedSubjects,
      weeklyHours: Number(weeklyHours),
      slotPreference
    });

    // Execute atomic transactional database inserts
    const result = await prisma.$transaction(async (tx) => {
      // 1. Create User
      const user = await tx.user.create({
        data: {
          phoneNumber,
          role: 'LEARNER',
          preferredLanguage,
          picturePinHash
        }
      });

      // 2. Create LearnerProfile
      const profile = await tx.learnerProfile.create({
        data: {
          userId: user.id,
          fullName,
          age: Number(age),
          ageCohort,
          occupationContext,
          preferredGuide,
          baselineLevel: 'BEGINNER',
          selectedSubjects: JSON.stringify(selectedSubjects),
          weeklyHours: Number(weeklyHours),
          slotPreference,
          villageName
        }
      });

      // 3. Create initial StreakLog
      await tx.streakLog.create({
        data: {
          profileId: profile.id,
          currentStreak: 0,
          maxStreak: 0,
          graceTokensRemaining: 2,
          milestoneBadges: JSON.stringify([])
        }
      });

      // 4. Create TimetableSlot records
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

      return { user, profile };
    });

    // Generate token
    const token = generateToken(result.user);

    // Return created details without hash
    const { picturePinHash: _, ...safeUser } = result.user;
    return res.status(201).json({
      status: 'success',
      token,
      user: safeUser,
      profile: result.profile
    });
  } catch (error) {
    return next(error);
  }
}

// Authenticates an adult learner using phone number and picture pin
async function loginPicturePin(req, res, next) {
  try {
    const { phoneNumber, picturePin } = req.body;

    // Validate inputs
    if (!phoneNumber || !picturePin) {
      return res.status(400).json({ status: 'error', message: 'phoneNumber and picturePin are required' });
    }

    if (!Array.isArray(picturePin) || picturePin.length !== 4) {
      return res.status(400).json({ status: 'error', message: 'picturePin must be an array of 4 icon strings' });
    }

    // Lookup user by phone number
    const user = await prisma.user.findUnique({
      where: { phoneNumber },
      include: { learnerProfile: true }
    });

    // Check user and pin existence
    if (!user || !user.picturePinHash) {
      return res.status(401).json({ status: 'error', message: 'Invalid phone number or picture pin' });
    }

    // Verify hashed picture pin
    const pinString = picturePin.join('-');
    const isValid = await bcrypt.compare(pinString, user.picturePinHash);
    if (!isValid) {
      return res.status(401).json({ status: 'error', message: 'Invalid phone number or picture pin' });
    }

    // Sign authentication token
    const token = generateToken(user);

    const { picturePinHash: _, passwordHash: __, ...safeUser } = user;
    return res.status(200).json({
      status: 'success',
      token,
      user: safeUser,
      profile: user.learnerProfile
    });
  } catch (error) {
    return next(error);
  }
}

// Authenticates an administrator with phone number and password
async function loginAdmin(req, res, next) {
  try {
    const { phoneNumber, password } = req.body;

    // Validate inputs
    if (!phoneNumber || !password) {
      return res.status(400).json({ status: 'error', message: 'phoneNumber and password are required' });
    }

    // Lookup admin user
    const user = await prisma.user.findUnique({ where: { phoneNumber } });

    // Ensure user exists and has admin privileges
    if (!user || user.role !== 'ADMIN' || !user.passwordHash) {
      return res.status(401).json({ status: 'error', message: 'Invalid admin credentials' });
    }

    // Verify password hash
    const isValid = await bcrypt.compare(password, user.passwordHash);
    if (!isValid) {
      return res.status(401).json({ status: 'error', message: 'Invalid admin credentials' });
    }

    // Sign authentication token
    const token = generateToken(user);

    const { passwordHash: _, picturePinHash: __, ...safeUser } = user;
    return res.status(200).json({
      status: 'success',
      token,
      user: safeUser
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  registerLearner,
  loginPicturePin,
  loginAdmin
};
