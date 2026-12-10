/**
 * Middleware to handle requests for unknown routes (404 Not Found)
 */
const notFoundHandler = (req, res, next) => {
  res.status(404).json({
    status: 'error',
    message: `Route not found: ${req.method} ${req.originalUrl}`
  });
};

/**
 * Global error handling middleware for uncaught exceptions/errors
 */
const errorHandler = (err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  console.error('Error occurred:', err.message);

  res.status(statusCode).json({
    status: 'error',
    message: err.message || 'Internal Server Error'
  });
};

module.exports = {
  notFoundHandler,
  errorHandler
};
