const crypto = require('crypto');

/**
 * Generate CSP nonce for inline scripts
 */
function generateNonce() {
  return crypto.randomBytes(16).toString('base64');
}

/**
 * CSP middleware that sets strict CSP header
 * For static files, we use 'self' for scripts (all scripts are from same origin)
 */
function cspMiddleware(req, res, next) {
  // Generate nonce for this request (for potential future use)
  res.locals.nonce = generateNonce();
  
  // Strict CSP policy
  const cspDirectives = [
    "default-src 'self'",
    "script-src 'self'", // All scripts are from same origin (static files)
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", // Inline styles needed for dynamic content
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: https:",
    "connect-src 'self'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    process.env.NODE_ENV === 'production' ? "upgrade-insecure-requests" : null
  ].filter(Boolean).join('; ');

  res.setHeader('Content-Security-Policy', cspDirectives);
  
  // CSP violation reporting endpoint (optional)
  if (process.env.CSP_REPORT_URI) {
    res.setHeader('Content-Security-Policy-Report-Only', `${cspDirectives}; report-uri ${process.env.CSP_REPORT_URI}`);
  }
  
  next();
}

module.exports = {
  generateNonce,
  cspMiddleware
};

