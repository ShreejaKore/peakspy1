const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/authMiddleware');
const {
  getLessons,
  getLessonQuiz,
  submitLessonQuiz,
  getCheckpoint,
  submitCheckpoint
} = require('../controllers/lessonController');

// --- Lesson & Quiz Routes ---
router.get('/', verifyToken, getLessons);
router.get('/:lessonId/quiz', verifyToken, getLessonQuiz);
router.post('/:lessonId/quiz/submit', verifyToken, submitLessonQuiz);

// --- Checkpoint Assessment Routes ---
router.get('/checkpoints/:groupNumber', verifyToken, getCheckpoint);
router.post('/checkpoints/:groupNumber/submit', verifyToken, submitCheckpoint);

module.exports = router;
