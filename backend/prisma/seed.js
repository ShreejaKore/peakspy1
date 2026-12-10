const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  console.log('--- Cleaning previous records ---');
  await prisma.motivationTemplate.deleteMany({});
  await prisma.competencyMilestone.deleteMany({});
  await prisma.attendanceLog.deleteMany({});
  await prisma.quizAttempt.deleteMany({});
  await prisma.quizQuestion.deleteMany({});
  await prisma.lesson.deleteMany({});
  await prisma.streakLog.deleteMany({});
  await prisma.timetableSlot.deleteMany({});
  await prisma.learnerProfile.deleteMany({});
  await prisma.user.deleteMany({});

  console.log('--- Seeding Motivation Templates ---');
  const motivationTemplates = [
    // 56+ Senior Cohort
    { ageCohort: '56+', contextTag: 'FAMILY', promptText: 'Dialing your children and grandchildren phone numbers independently and reading their messages will be effortless.' },
    { ageCohort: '56+', contextTag: 'HEALTH', promptText: 'Checking your medicine strip dosages, timings, and expiry dates without depending on anyone else.' },
    { ageCohort: '56+', contextTag: 'MARKET', promptText: 'Reading bus route numbers, destination boards, and grocery slips with complete confidence.' },
    // 36-55 Working-Age Cohort
    { ageCohort: '36-55', contextTag: 'MARKET', promptText: 'Handling cash notes (₹50, ₹100, ₹500), verifying change, and protecting your hard-earned wages.' },
    { ageCohort: '36-55', contextTag: 'WORK', promptText: 'Reviewing daily work slips, calculating piece-rate sums, and managing SHG loan registers accurately.' },
    { ageCohort: '36-55', contextTag: 'FAMILY', promptText: 'Helping children with basic school notices and reading household electricity or ration receipts.' },
    // 18-35 Young Adult Cohort
    { ageCohort: '18-35', contextTag: 'DIGITAL', promptText: 'Mastering smartphone navigation, safe UPI payments with soundbox alerts, and digital independence.' },
    { ageCohort: '18-35', contextTag: 'WORK', promptText: 'Signing official bank documents, understanding job agreements, and moving ahead in work.' }
  ];

  for (const t of motivationTemplates) {
    await prisma.motivationTemplate.create({ data: t });
  }

  console.log('--- Seeding Admin User ---');
  const adminPasswordHash = await bcrypt.hash('adminPass123', 10);
  const adminUser = await prisma.user.create({
    data: {
      phoneNumber: '+919999900000',
      role: 'ADMIN',
      preferredLanguage: 'KN',
      passwordHash: adminPasswordHash
    }
  });

  console.log('--- Seeding Adult Learners ---');
  const defaultPin = ['1', '2', '3', '4'].join('-');
  const defaultPinHash = await bcrypt.hash(defaultPin, 10);

  const learnersData = [
    {
      phone: '+919888800001',
      lang: 'KN',
      fullName: 'Lakshmi Devi',
      age: 46,
      cohort: 'MIDDLE_AGED',
      occupation: 'Handloom Weaver & Artisan',
      guide: 'FEMALE',
      baseline: 'LEVEL_1_BEGINNER',
      subjectLevels: { LITERACY: 'LEVEL_1', NUMERACY: 'LEVEL_2' },
      subjects: ['LITERACY', 'NUMERACY'],
      goals: { wantEnglish: true, handleMoney: true, usePhone: false },
      hours: 5.0,
      slot: 'AFTERNOON',
      village: 'Hosahalli',
      streak: 8,
      maxStreak: 12,
      badges: ['7_DAY'],
      attendance: [
        { date: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000), status: 'PRESENT', remarks: 'Good engagement with Kannada vowels' },
        { date: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), status: 'PRESENT', remarks: 'Practiced yarn count calculation' },
        { date: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), status: 'PRESENT', remarks: 'Active in group discussion' }
      ]
    },
    {
      phone: '+919888800002',
      lang: 'KN',
      fullName: 'Ramesh Gowda',
      age: 52,
      cohort: 'MIDDLE_AGED',
      occupation: 'Dairy & Crop Farmer',
      guide: 'MALE',
      baseline: 'LEVEL_1_BEGINNER',
      subjectLevels: { NUMERACY: 'LEVEL_1', DIGITAL: 'LEVEL_1' },
      subjects: ['NUMERACY', 'DIGITAL'],
      goals: { wantEnglish: false, handleMoney: true, usePhone: true },
      hours: 6.0,
      slot: 'EVENING',
      village: 'Maddur Kere',
      streak: 5,
      maxStreak: 9,
      badges: [],
      attendance: [
        { date: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), status: 'PRESENT', remarks: 'Learned to read milk collection receipt' },
        { date: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), status: 'PRESENT', remarks: 'Calculator practice on smartphone' }
      ]
    },
    {
      phone: '+919888800003',
      lang: 'KN',
      fullName: 'Kavitha S.',
      age: 34,
      cohort: 'YOUNG_ADULT',
      guide: 'FEMALE',
      occupation: 'SHG Treasurer & Tailor',
      baseline: 'LEVEL_2_FOUNDATIONAL',
      subjectLevels: { LITERACY: 'LEVEL_2', NUMERACY: 'LEVEL_2', DIGITAL: 'LEVEL_2' },
      subjects: ['LITERACY', 'NUMERACY', 'DIGITAL'],
      goals: { wantEnglish: true, handleMoney: true, usePhone: true },
      hours: 4.5,
      slot: 'AFTERNOON',
      village: 'Geddalahalli',
      streak: 14,
      maxStreak: 14,
      badges: ['7_DAY', '14_DAY'],
      attendance: [
        { date: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), status: 'PRESENT', remarks: 'Completed UPI QR code scan lesson' },
        { date: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), status: 'PRESENT', remarks: 'Maintained SHG loan registry' }
      ]
    },
    {
      phone: '+919888800004',
      lang: 'HI',
      fullName: 'Basavaraj Patil',
      age: 61,
      cohort: 'SENIOR',
      guide: 'MALE',
      occupation: 'Retired Construction Labourer',
      baseline: 'LEVEL_1_BEGINNER',
      subjectLevels: { LITERACY: 'LEVEL_1' },
      subjects: ['LITERACY'],
      goals: { wantEnglish: true, handleMoney: false, usePhone: false },
      hours: 3.5,
      slot: 'MORNING',
      village: 'Bidar Rural',
      streak: 3,
      maxStreak: 6,
      badges: [],
      attendance: [
        { date: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), status: 'PRESENT', remarks: 'Practicing reading destination bus boards' }
      ]
    },
    {
      phone: '+919888800005',
      lang: 'TA',
      fullName: 'Meena Murugan',
      age: 39,
      cohort: 'YOUNG_ADULT',
      guide: 'FEMALE',
      occupation: 'Vegetable Vendor',
      baseline: 'LEVEL_1_BEGINNER',
      subjectLevels: { NUMERACY: 'LEVEL_1', DIGITAL: 'LEVEL_1' },
      subjects: ['NUMERACY', 'DIGITAL'],
      goals: { wantEnglish: false, handleMoney: true, usePhone: true },
      hours: 5.0,
      slot: 'AFTERNOON',
      village: 'Kolar Gold Fields Border',
      streak: 6,
      maxStreak: 10,
      badges: [],
      attendance: [
        { date: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), status: 'PRESENT', remarks: 'Trained on currency denomination counting' },
        { date: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), status: 'PRESENT', remarks: 'Hands-on training with soundbox payments' }
      ]
    }
  ];

  for (const learner of learnersData) {
    const user = await prisma.user.create({
      data: {
        phoneNumber: learner.phone,
        role: 'LEARNER',
        preferredLanguage: learner.lang,
        picturePinHash: defaultPinHash
      }
    });

    const profile = await prisma.learnerProfile.create({
      data: {
        userId: user.id,
        fullName: learner.fullName,
        age: learner.age,
        ageCohort: learner.cohort,
        occupationContext: learner.occupation,
        preferredGuide: learner.guide,
        baselineLevel: learner.baseline,
        subjectLevels: JSON.stringify(learner.subjectLevels),
        selectedSubjects: JSON.stringify(learner.subjects),
        goalsAndInterests: JSON.stringify(learner.goals),
        weeklyHours: learner.hours,
        slotPreference: learner.slot,
        villageName: learner.village
      }
    });

    await prisma.streakLog.create({
      data: {
        profileId: profile.id,
        currentStreak: learner.streak,
        maxStreak: learner.maxStreak,
        graceTokensRemaining: 2,
        milestoneBadges: JSON.stringify(learner.badges)
      }
    });

    await prisma.timetableSlot.create({
      data: {
        profileId: profile.id,
        dayOfWeek: 'MON',
        subjectCode: learner.subjects[0] || 'LITERACY',
        startTime: '13:30',
        endTime: '14:15',
        durationMins: 45,
        isCompleted: true
      }
    });

    for (const att of learner.attendance) {
      await prisma.attendanceLog.create({
        data: {
          profileId: profile.id,
          markedById: adminUser.id,
          sessionDate: att.date,
          status: att.status,
          remarks: att.remarks
        }
      });
    }

    await prisma.competencyMilestone.create({
      data: {
        profileId: profile.id,
        category: 'SIGN_NAME',
        isAchieved: true,
        certifiedById: adminUser.id,
        achievedDate: new Date()
      }
    });
  }

  console.log('--- Seeding Comprehensive 10-Lesson Tracks & 5-Question Quizzes ---');

  // Track 1: Communicating in English & Reading (LITERACY) - 10 Lessons
  const literacyLessons = [
    { seq: 1, title: 'Recognizing Common Letters & Sounds (A, B, C, D)', context: 'GENERAL', recap: 'Match letter shapes with familiar sounds: A for Apple, B for Bus.' },
    { seq: 2, title: 'Writing Your Signature on Paper', context: 'WORK', recap: 'Hold the pen steadily. Practice the first letter of your name clearly.' },
    { seq: 3, title: 'Reading Village Bus Destination Boards', context: 'MARKET', recap: 'Look at the bold destination letters on the front bus board.' },
    { seq: 4, title: 'Reading Hospital & Clinic Direction Boards', context: 'HEALTH', recap: 'Identify Doctor (Dr.), Pharmacy (Meds), and Emergency signs.' },
    { seq: 5, title: 'Reading Medicine Strips & Expiry Dates', context: 'HEALTH', recap: 'EXP means Expiry Date. Numbers following it indicate month and year.' },
    { seq: 6, title: 'Identifying Your Child School Notices', context: 'FAMILY', recap: 'Look for the Date at the top and the bold words: Holiday, Fee, or Meeting.' },
    { seq: 7, title: 'Everyday English Greetings & Polite Words', context: 'GENERAL', recap: 'Use Hello, Please, Thank You, and Good Morning in daily talks.' },
    { seq: 8, title: 'Reading Bank Forms & Passbook Headings', context: 'WORK', recap: 'A/C means Account Number, BAL means Balance amount.' },
    { seq: 9, title: 'Understanding Ration Shop Boards & Slips', context: 'MARKET', recap: 'Check your card category, commodity name (Rice, Wheat, Oil), and quota.' },
    { seq: 10, title: 'Forming Simple Everyday Sentences', context: 'GENERAL', recap: 'Combine Subject + Action: "I want ticket", "This is correct".' }
  ];

  // Track 2: Basic Maths & Everyday Money (NUMERACY) - 10 Lessons
  const numeracyLessons = [
    { seq: 1, title: 'Recognizing Digits 0 to 9 and Value Concepts', context: 'GENERAL', recap: 'Digits 0 to 9 are the building blocks of every price and quantity.' },
    { seq: 2, title: 'Counting Currency Notes (₹10, ₹20, ₹50)', context: 'MARKET', recap: 'Check note color: ₹10 is brown, ₹20 is greenish-yellow, ₹50 is fluorescent blue.' },
    { seq: 3, title: 'Higher Currency Notes (₹100, ₹200, ₹500)', context: 'MARKET', recap: '₹100 is lavender, ₹200 is bright orange, ₹500 is stone grey. Always check the watermark.' },
    { seq: 4, title: 'Calculating Market Change & Purchase Sums', context: 'MARKET', recap: 'Subtract purchase cost from cash handed over: ₹50 paid for ₹35 goods gives ₹15 change.' },
    { seq: 5, title: 'Measuring Quantities: Kilograms & Litres', context: 'MARKET', recap: '1 kg = 1000 grams, 1/2 kg = 500 grams. Always check the scale pointer.' },
    { seq: 6, title: 'Calculating Daily Wages and Shift Hours', context: 'WORK', recap: 'Hourly rate multiplied by work hours gives the expected daily wage.' },
    { seq: 7, title: 'Verifying Milk Dairy & Harvest Slips', context: 'WORK', recap: 'Check Fat percentage, Quantity in Litres, and Total Amount on the printout.' },
    { seq: 8, title: 'Tracking Self-Help Group (SHG) Savings & Loans', context: 'WORK', recap: 'Record monthly installment and subtract it from the remaining loan balance.' },
    { seq: 9, title: 'Reading Electricity & Utility Bills', context: 'FAMILY', recap: 'Locate Due Date and Net Payable Amount in bold.' },
    { seq: 10, title: 'Monthly Budget Planning & Cash Savings', context: 'FAMILY', recap: 'Income minus necessary expenses equals monthly savings.' }
  ];

  // Track 3: Digital Literacy & Smartphone Safety (DIGITAL) - 10 Lessons
  const digitalLessons = [
    { seq: 1, title: 'Recognizing Smartphone Icons & Screen Gestures', context: 'GENERAL', recap: 'Tap to open, swipe to scroll, press back arrow to return.' },
    { seq: 2, title: 'Using Phone Dialer & Saving Family Contacts', context: 'FAMILY', recap: 'Dial 10-digit mobile numbers and save with a recognizable name icon.' },
    { seq: 3, title: 'Sending Voice Notes on WhatsApp', context: 'FAMILY', recap: 'Hold down the green microphone icon, speak clearly, and release to send.' },
    { seq: 4, title: 'Answering & Declining Phone Calls', context: 'GENERAL', recap: 'Swipe green up/right to accept, swipe red to reject or silence.' },
    { seq: 5, title: 'Safe UPI QR Scanner & Merchant Soundbox', context: 'DIGITAL_SAFETY', recap: 'Point camera at merchant square QR. Listen for soundbox voice confirmation.' },
    { seq: 6, title: 'Confidentiality of 4/6 Digit UPI Secret PIN', context: 'DIGITAL_SAFETY', recap: 'Never share UPI PIN with callers. Receiving money NEVER requires entering your PIN.' },
    { seq: 7, title: 'Setting Screen Lock: Pattern, PIN & Fingerprint', context: 'DIGITAL_SAFETY', recap: 'Protect your phone by locking it with a secret PIN or thumbprint.' },
    { seq: 8, title: 'Checking Bank Balance via Mobile App / Missed Call', context: 'WORK', recap: 'Use authorized bank application or toll-free missed call service.' },
    { seq: 9, title: 'Spotting Scam Calls & Fake Prize SMS', context: 'DIGITAL_SAFETY', recap: 'Ignore calls asking for OTPs or promising lottery money.' },
    { seq: 10, title: 'Using Google Maps & Audio Search for Directions', context: 'MARKET', recap: 'Tap the mic in search and say your village or hospital name.' }
  ];

  const tracks = [
    { code: 'LITERACY', lessons: literacyLessons },
    { code: 'NUMERACY', lessons: numeracyLessons },
    { code: 'DIGITAL', lessons: digitalLessons }
  ];

  for (const track of tracks) {
    for (const l of track.lessons) {
      const lesson = await prisma.lesson.create({
        data: {
          subjectCode: track.code,
          level: l.seq <= 3 ? 'LEVEL_1' : (l.seq <= 7 ? 'LEVEL_2' : 'LEVEL_3'),
          sequenceOrder: l.seq,
          title: l.title,
          realWorldContext: l.context,
          videoUrl: `https://assets.adultliteracy.org/videos/${track.code.toLowerCase()}_seq${l.seq}.mp4`,
          recapSummaryText: l.recap
        }
      });

      // Create 5 Quiz Questions for each lesson
      for (let qIdx = 1; qIdx <= 5; qIdx++) {
        await prisma.quizQuestion.create({
          data: {
            lessonId: lesson.id,
            subjectCode: track.code,
            isCheckpoint: false,
            questionText: `[${track.code} Q${qIdx}] Understanding: ${l.title} (Practice ${qIdx})`,
            audioPromptKey: `audio_${track.code.toLowerCase()}_s${l.seq}_q${qIdx}`,
            optionsJson: JSON.stringify([
              { id: 'opt_1', text: `Correct practice answer for ${l.title}` },
              { id: 'opt_2', text: 'Incorrect option A' },
              { id: 'opt_3', text: 'Incorrect option B' },
              { id: 'opt_4', text: 'Incorrect option C' }
            ]),
            correctOptionId: 'opt_1'
          }
        });
      }
    }

    console.log(`Created 10 lessons with 50 quiz questions for [${track.code}]`);

    // Create 30 Checkpoint Questions for Group 1 (covering lessons 1-10)
    for (let cIdx = 1; cIdx <= 30; cIdx++) {
      await prisma.quizQuestion.create({
        data: {
          subjectCode: track.code,
          checkpointGroup: 1,
          isCheckpoint: true,
          questionText: `[${track.code} Checkpoint 1] Assessment question #${cIdx} covering foundational concepts`,
          audioPromptKey: `audio_cp1_${track.code.toLowerCase()}_q${cIdx}`,
          optionsJson: JSON.stringify([
            { id: 'opt_1', text: `Mastery verification option for question ${cIdx}` },
            { id: 'opt_2', text: 'Distractor option A' },
            { id: 'opt_3', text: 'Distractor option B' },
            { id: 'opt_4', text: 'Distractor option C' }
          ]),
          correctOptionId: 'opt_1'
        }
      });
    }

    console.log(`Created 30 checkpoint questions for [${track.code}] Checkpoint Group 1`);
  }

  console.log('--- All Seeding Completed Successfully! ---');
}

main()
  .catch((e) => {
    console.error('Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
