const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/authMiddleware');
const { getMySchedule, regenerateSchedule, completeSlot } = require('../controllers/scheduleController');

// --- Schedule Management Routes ---
router.get('/me', verifyToken, getMySchedule);
router.post('/me/regenerate', verifyToken, regenerateSchedule);
router.patch('/slots/:slotId/complete', verifyToken, completeSlot);

module.exports = router;
