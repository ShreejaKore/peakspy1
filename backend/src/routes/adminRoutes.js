const express = require('express');
const router = express.Router();
const { verifyToken, requireRole } = require('../middleware/authMiddleware');
const {
  getDashboard,
  recordAttendance,
  certifyMilestone,
  exportCohortCsv
} = require('../controllers/adminController');

// --- Admin Route Protection ---
router.use(verifyToken, requireRole('ADMIN'));

// --- Dashboard & Monitoring ---
router.get('/dashboard', getDashboard);
router.post('/attendance', recordAttendance);
router.patch('/learners/:profileId/milestones/:category', certifyMilestone);
router.get('/export/csv', exportCohortCsv);

module.exports = router;
