const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/authMiddleware');
const {
  getMyProfile,
  updatePreferences,
  saveInterestsAndGetRecommendations,
  selectSubjects,
  submitSubjectPlacement,
  getMotivation
} = require('../controllers/learnerController');

// --- Learner Profile & Preferences ---
router.get('/me', verifyToken, getMyProfile);
router.patch('/me/preferences', verifyToken, updatePreferences);
router.get('/me/motivation', verifyToken, getMotivation);

// --- Personalized Recommendation & Placement Assessment Flow ---
router.post('/me/recommendations', verifyToken, saveInterestsAndGetRecommendations);
router.post('/me/select-subjects', verifyToken, selectSubjects);
router.post('/me/subject-placement', verifyToken, submitSubjectPlacement);

module.exports = router;
