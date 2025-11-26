const AuditLog = require('../models/AuditLog');
const crypto = require('crypto');

/**
 * Generate a request fingerprint for tracking
 */
function generateRequestFingerprint(req) {
  const components = [
    req.ip,
    req.get('user-agent') || '',
    req.get('accept-language') || '',
    req.get('accept-encoding') || ''
  ].join('|');
  
  return crypto.createHash('sha256').update(components).digest('hex').substring(0, 16);
}

/**
 * Audit logging middleware
 */
async function auditLog(action, req, res, options = {}) {
  try {
    const logEntry = {
      userId: req.userId || null,
      action,
      resource: options.resource || req.path,
      ipAddress: req.ip || req.connection?.remoteAddress || 'unknown',
      userAgent: req.get('user-agent') || 'unknown',
      requestFingerprint: generateRequestFingerprint(req),
      success: options.success !== false,
      errorMessage: options.errorMessage || null,
      metadata: options.metadata || {}
    };

    await AuditLog.create(logEntry);
  } catch (error) {
    // Don't fail the request if audit logging fails
    console.error('Audit logging error:', error.message);
  }
}

/**
 * Middleware to log authentication attempts
 */
async function logAuthAttempt(req, res, next) {
  const originalJson = res.json.bind(res);
  
  res.json = function(data) {
    const isLogin = req.path.includes('/login');
    const isSetup = req.path.includes('/setup');
    const isSuccess = res.statusCode === 200 || res.statusCode === 201;
    
    if (isLogin || isSetup) {
      const action = isSetup ? 'AUTH_SETUP' : (isSuccess ? 'AUTH_LOGIN_SUCCESS' : 'AUTH_LOGIN_FAILURE');
      auditLog(action, req, res, {
        success: isSuccess,
        errorMessage: isSuccess ? null : data.error || 'Authentication failed'
      });
    }
    
    return originalJson(data);
  };
  
  next();
}

/**
 * Middleware to log entry operations
 */
function logEntryOperation(action) {
  return async (req, res, next) => {
    const originalJson = res.json.bind(res);
    
    res.json = function(data) {
      const isSuccess = res.statusCode < 400;
      // Call auditLog asynchronously but don't wait for it
      auditLog(action, req, res, {
        success: isSuccess,
        resource: req.params.id || 'multiple',
        errorMessage: isSuccess ? null : data.error
      }).catch(err => {
        // Silently handle audit logging errors
        console.error('Audit logging error:', err.message);
      });
      return originalJson(data);
    };
    
    next();
  };
}

/**
 * Log authorization failures
 */
async function logAuthorizationFailure(req, res, next) {
  auditLog('AUTHORIZATION_FAILURE', req, res, {
    success: false,
    errorMessage: 'Unauthorized access attempt'
  });
  next();
}

/**
 * Log rate limit violations
 */
async function logRateLimitViolation(req, res, next) {
  auditLog('RATE_LIMIT_EXCEEDED', req, res, {
    success: false,
    metadata: {
      path: req.path,
      method: req.method
    }
  });
  next();
}

module.exports = {
  auditLog,
  logAuthAttempt,
  logEntryOperation,
  logAuthorizationFailure,
  logRateLimitViolation
};

