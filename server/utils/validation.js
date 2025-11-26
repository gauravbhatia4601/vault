const { body, param, validationResult } = require('express-validator');
const validator = require('validator');

/**
 * Base64 validation regex
 */
const base64Regex = /^[A-Za-z0-9+/]+={0,2}$/;

/**
 * Validate encrypted field structure
 */
function validateEncryptedField(fieldName) {
  return body(fieldName)
    .custom((value) => {
      if (!value || typeof value !== 'object') {
        throw new Error(`${fieldName} must be an object`);
      }
      if (!value.encrypted || !value.iv) {
        throw new Error(`${fieldName} must have encrypted and iv properties`);
      }
      if (!base64Regex.test(value.encrypted)) {
        throw new Error(`${fieldName}.encrypted must be valid base64`);
      }
      if (!base64Regex.test(value.iv)) {
        throw new Error(`${fieldName}.iv must be valid base64`);
      }
      // Validate IV length (12 bytes for AES-GCM = 16 base64 characters)
      const ivBuffer = Buffer.from(value.iv, 'base64');
      if (ivBuffer.length !== 12) {
        throw new Error(`${fieldName}.iv must be exactly 12 bytes`);
      }
      return true;
    });
}

/**
 * Validate MongoDB ObjectId
 */
function validateObjectId(paramName = 'id') {
  return param(paramName)
    .isMongoId()
    .withMessage(`Invalid ${paramName} format`);
}

/**
 * Sanitize string input
 */
function sanitizeString(fieldName, maxLength = 1000) {
  return body(fieldName)
    .optional()
    .trim()
    .isLength({ max: maxLength })
    .withMessage(`${fieldName} must not exceed ${maxLength} characters`)
    .customSanitizer((value) => {
      if (typeof value === 'string') {
        return validator.escape(value);
      }
      return value;
    });
}

/**
 * Validate password strength
 */
function validatePasswordStrength() {
  return body('password')
    .isLength({ min: 12 })
    .withMessage('Password must be at least 12 characters')
    .matches(/[A-Z]/)
    .withMessage('Password must contain at least one uppercase letter')
    .matches(/[a-z]/)
    .withMessage('Password must contain at least one lowercase letter')
    .matches(/[0-9]/)
    .withMessage('Password must contain at least one number')
    .matches(/[^A-Za-z0-9]/)
    .withMessage('Password must contain at least one special character');
}

/**
 * Validate request size
 */
function validateRequestSize(maxSize = 10 * 1024 * 1024) { // 10MB default
  return (req, res, next) => {
    const contentLength = parseInt(req.get('content-length') || '0');
    if (contentLength > maxSize) {
      return res.status(413).json({
        error: 'Request too large',
        message: `Request size exceeds ${maxSize / 1024 / 1024}MB limit`
      });
    }
    next();
  };
}

/**
 * Handle validation errors
 */
function handleValidationErrors(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Validation failed',
      errors: errors.array().map(err => ({
        field: err.path || err.param,
        message: err.msg
      }))
    });
  }
  next();
}

/**
 * Sanitize MongoDB query to prevent NoSQL injection
 */
function sanitizeQuery(query) {
  const sanitized = {};
  for (const [key, value] of Object.entries(query)) {
    // Remove dangerous operators
    if (key.startsWith('$')) {
      continue;
    }
    // Sanitize value
    if (typeof value === 'string') {
      sanitized[key] = validator.escape(value);
    } else if (typeof value === 'object' && value !== null) {
      sanitized[key] = sanitizeQuery(value);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

module.exports = {
  validateEncryptedField,
  validateObjectId,
  sanitizeString,
  validatePasswordStrength,
  validateRequestSize,
  handleValidationErrors,
  sanitizeQuery,
  base64Regex
};

