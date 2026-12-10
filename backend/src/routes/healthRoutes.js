const express = require('express');
const router = express.Router();

/**
 * GET /api/health
 * Simple health check route to verify backend status.
 */
router.get('/', (req, res) => {
  res.status(200).json({
    status: 'ok',
    project: 'Adult Literacy Program Backend',
    message: 'Server is running properly!'
  });
});

module.exports = router;
