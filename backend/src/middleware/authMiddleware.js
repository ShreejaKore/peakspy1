// JSON Web Token module for verifying authentication headers
const jwt = require('jsonwebtoken');

// Secret key fallback for signing and verifying tokens
const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret';

// Middleware to verify incoming Bearer token in the Authorization header
function verifyToken(req, res, next) {
  // Read header string
  const authHeader = req.headers['authorization'] || req.headers['Authorization'];

  // Check Bearer prefix presence
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ status: 'error', message: 'Access denied: Bearer token required' });
  }

  // Extract raw token
  const token = authHeader.split(' ')[1];

  try {
    // Decode and verify token
    const decoded = jwt.verify(token, JWT_SECRET);
    // Attach user payload to request
    req.user = { id: decoded.id, role: decoded.role };
    return next();
  } catch (err) {
    // Return unauthorized for invalid or expired tokens
    return res.status(401).json({ status: 'error', message: 'Invalid or expired token' });
  }
}

// Middleware factory to enforce required role permissions
function requireRole(role) {
  return (req, res, next) => {
    // Deny request if user payload is missing or role does not match
    if (!req.user || req.user.role !== role) {
      return res.status(403).json({ status: 'error', message: 'Forbidden: Insufficient permissions' });
    }
    return next();
  };
}

module.exports = {
  verifyToken,
  requireRole
};
