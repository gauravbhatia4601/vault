const jwt = require('jsonwebtoken');
const { auditLog } = require('./audit');
const { getTokenFromRequest } = require('../utils/cookies');

const auth = async (req, res, next) => {
  try {
    // Get token from cookie (preferred) or Authorization header (fallback)
    const token = getTokenFromRequest(req);

    if (!token) {
      await auditLog('AUTH_TOKEN_INVALID', req, res, {
        success: false,
        errorMessage: 'No token provided'
      });
      return res.status(401).json({ error: 'Authentication required' });
    }

    // Verify token with explicit algorithm to prevent algorithm confusion attacks
    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ['HS256'] // Only accept HS256, reject 'none' algorithm
    });
    
    req.userId = decoded.userId;
    req.tokenExp = decoded.exp;

    next();
  } catch (error) {
    await auditLog('AUTH_TOKEN_INVALID', req, res, {
      success: false,
      errorMessage: error.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token'
    });
    res.status(401).json({ error: 'Invalid or expired token' });
  }
};

module.exports = auth;
