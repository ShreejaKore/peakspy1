const express = require('express');
const cors = require('cors');
const healthRoutes = require('./routes/healthRoutes');
const authRoutes = require('./routes/authRoutes');
const learnerRoutes = require('./routes/learnerRoutes');
const scheduleRoutes = require('./routes/scheduleRoutes');
const lessonRoutes = require('./routes/lessonRoutes');
const adminRoutes = require('./routes/adminRoutes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const app = express();

// --- Middleware Configuration ---
const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
app.use(cors({
  origin: clientOrigin,
  credentials: true
}));
app.use(express.json());

// --- Route Mounting ---
app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/learners', learnerRoutes);
app.use('/api/schedule', scheduleRoutes);
app.use('/api/lessons', lessonRoutes);
app.use('/api/admin', adminRoutes);

// --- Error Handling ---
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
