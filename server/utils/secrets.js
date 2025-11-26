/**
 * Secrets management utilities
 */

/**
 * Validate required environment variables on startup
 */
function validateEnvironmentVariables() {
  const required = [
    'JWT_SECRET',
    'MONGODB_URI'
  ];

  const missing = required.filter(key => !process.env[key]);
  
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }

  // Validate JWT_SECRET strength
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length < 32) {
    console.warn('⚠️  WARNING: JWT_SECRET should be at least 32 characters long');
  }

  // Validate MONGODB_URI format
  if (process.env.MONGODB_URI && !process.env.MONGODB_URI.startsWith('mongodb')) {
    throw new Error('Invalid MONGODB_URI format');
  }

  return true;
}

/**
 * Check .env file permissions (Unix/Linux only)
 */
function checkEnvFilePermissions() {
  if (process.platform === 'win32') {
    return true; // Skip on Windows
  }

  try {
    const fs = require('fs');
    const path = require('path');
    const envPath = path.join(process.cwd(), '.env');
    
    if (fs.existsSync(envPath)) {
      const stats = fs.statSync(envPath);
      const mode = stats.mode & parseInt('777', 8);
      
      // Check if file is readable only by owner (600) or more restrictive
      if (mode > parseInt('600', 8)) {
        console.warn('⚠️  WARNING: .env file permissions are too permissive. Recommended: 600 (rw-------)');
        return false;
      }
    }
  } catch (error) {
    // File might not exist or we can't check permissions
  }

  return true;
}

module.exports = {
  validateEnvironmentVariables,
  checkEnvFilePermissions
};

