// Router initialization
const express = require('express');
const router = express.Router();

// Controller handlers
const { registerLearner, loginPicturePin, loginAdmin } = require('../controllers/authController');

// Route to register a new learner with picture pin and preferences
router.post('/register-learner', registerLearner);

// Route for learner picture pin login
router.post('/login-picture-pin', loginPicturePin);

// Route for administrator password login
router.post('/login-admin', loginAdmin);

module.exports = router;
