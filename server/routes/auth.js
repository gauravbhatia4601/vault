const express = require('express');
const router = express.Router();
const User = require('../models/User');
const jwt = require('jsonwebtoken');
const { logAuthAttempt, auditLog } = require('../middleware/audit');
const { validatePasswordStrength, handleValidationErrors, validateRequestSize } = require('../utils/validation');
const { body } = require('express-validator');
const { detectSuspiciousActivity, alertOnSecurityEvent } = require('../utils/monitoring');
const { generateAccessToken, createRefreshToken, verifyAndRotateRefreshToken, revokeRefreshToken, revokeAllUserTokens } = require('../utils/tokenManager');
const { setAccessTokenCookie, setRefreshTokenCookie, clearAuthCookies, getTokenFromRequest } = require('../utils/cookies');
const crypto = require('crypto');

// Check if master password is set
router.get('/status', async (req, res) => {
  try {
    // Ensure database is connected (important for serverless/Vercel)
    const connectDB = require('../config/database');
    await connectDB();
    
    // Check if database is ready
    const mongoose = require('mongoose');
    if (mongoose.connection.readyState !== 1) {
      // Wait a bit for connection to establish
      await new Promise((resolve) => setTimeout(resolve, 1000));
      if (mongoose.connection.readyState !== 1) {
        return res.status(503).json({ error: 'Database not connected' });
      }
    }
    
    const isConfigured = await User.isPasswordConfigured();
    res.json({ isConfigured });
  } catch (error) {
    // Log error for debugging (server-side only)
    console.error('Error in /auth/status:', error.message);
    if (error.stack) {
      console.error('Stack:', error.stack);
    }
    res.status(500).json({ error: 'Server error' });
  }
});

// Apply audit logging to auth routes
router.use('/login', logAuthAttempt);
router.use('/setup', logAuthAttempt);

// Setup master password (ONE TIME ONLY)
router.post('/setup', 
  validateRequestSize(1024 * 1024), // 1MB limit for setup
  validatePasswordStrength(),
  handleValidationErrors,
  async (req, res) => {
  try {
    const { password, salt, authTest } = req.body;

    // Check if password is already configured
    const isConfigured = await User.isPasswordConfigured();
    if (isConfigured) {
      return res.status(403).json({
        error: 'Master password already set. Cannot be changed.'
      });
    }

    // Validate input
    if (!password || !salt || !authTest) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Validate salt format (base64)
    const base64Regex = /^[A-Za-z0-9+/]+={0,2}$/;
    if (typeof salt !== 'string' || !base64Regex.test(salt)) {
      return res.status(400).json({ error: 'Invalid salt format' });
    }

    // Validate authTest structure
    if (!authTest || typeof authTest !== 'object' || !authTest.data || !authTest.iv) {
      return res.status(400).json({ error: 'Invalid authTest structure' });
    }

    // Validate authTest data format (base64)
    if (!base64Regex.test(authTest.data) || !base64Regex.test(authTest.iv)) {
      return res.status(400).json({ error: 'Invalid authTest format' });
    }

    // Create user with master password
    const user = new User({
      masterPasswordHash: password, // Will be hashed by pre-save hook
      salt,
      authTest,
      isPasswordSet: true
    });

    await user.save();

    // Generate device fingerprint
    const deviceFingerprint = crypto.createHash('sha256')
      .update(req.ip + (req.get('user-agent') || ''))
      .digest('hex')
      .substring(0, 16);

    // Generate access token and refresh token
    const accessToken = generateAccessToken(user._id);
    const refreshToken = await createRefreshToken(user._id, {
      fingerprint: deviceFingerprint,
      ipAddress: req.ip,
      userAgent: req.get('user-agent')
    });

    // Set secure httpOnly cookies
    setAccessTokenCookie(res, accessToken);
    setRefreshTokenCookie(res, refreshToken);

    res.status(201).json({
      message: 'Master password set successfully',
      salt: user.salt
      // Tokens are now in httpOnly cookies, not in response body
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to setup master password' });
  }
});

// Login with master password
router.post('/login',
  validateRequestSize(1024 * 1024), // 1MB limit
  body('password')
    .notEmpty()
    .withMessage('Password required')
    .isString()
    .withMessage('Invalid password format')
    .trim(),
  handleValidationErrors,
  async (req, res) => {
  try {
    const { password } = req.body;
    
    // Ensure password is a string and not empty after trimming
    if (!password || typeof password !== 'string' || password.trim().length === 0) {
      return res.status(400).json({ error: 'Password is required' });
    }

    // Find user (there should only be one)
    const user = await User.findOne({ isPasswordSet: true }).select('+masterPasswordHash');

    if (!user) {
      return res.status(404).json({ error: 'Master password not set' });
    }

    // Check for suspicious activity before authentication
    const suspicious = await detectSuspiciousActivity(null, req.ip);
    if (suspicious.suspicious) {
      await alertOnSecurityEvent(suspicious);
    }

    // Verify password
    const isValid = await user.verifyPassword(password);

    if (!isValid) {
      // Add delay to prevent timing attacks
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // Log failed attempt and check for suspicious activity
      await auditLog('AUTH_LOGIN_FAILURE', req, res, {
        success: false,
        errorMessage: 'Incorrect password'
      });
      
      const suspiciousAfter = await detectSuspiciousActivity(null, req.ip);
      if (suspiciousAfter.suspicious) {
        await alertOnSecurityEvent(suspiciousAfter);
      }
      
      return res.status(401).json({ error: 'Incorrect password' });
    }

    // Generate device fingerprint
    const deviceFingerprint = crypto.createHash('sha256')
      .update(req.ip + (req.get('user-agent') || ''))
      .digest('hex')
      .substring(0, 16);

    // Generate access token and refresh token
    const accessToken = generateAccessToken(user._id);
    const refreshToken = await createRefreshToken(user._id, {
      fingerprint: deviceFingerprint,
      ipAddress: req.ip,
      userAgent: req.get('user-agent')
    });

    // Set secure httpOnly cookies
    setAccessTokenCookie(res, accessToken);
    setRefreshTokenCookie(res, refreshToken);

    res.json({
      message: 'Login successful',
      salt: user.salt,
      authTest: user.authTest
      // Tokens are now in httpOnly cookies, not in response body
    });
  } catch (error) {
    res.status(500).json({ error: 'Login failed' });
  }
});

// Verify token (session check)
router.get('/verify', async (req, res) => {
  try {
    const token = getTokenFromRequest(req);

    if (!token) {
      return res.json({ valid: false });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ['HS256'] // Only accept HS256
    });
    res.json({ valid: true, userId: decoded.userId });
  } catch (error) {
    res.json({ valid: false });
  }
});

// Refresh access token
router.post('/refresh', async (req, res) => {
  try {
    // Get refresh token from cookie or body (for backward compatibility)
    const refreshToken = req.cookies?.refresh_token || req.body.refreshToken;

    if (!refreshToken) {
      return res.status(400).json({ error: 'Refresh token required' });
    }

    // Generate device fingerprint
    const deviceFingerprint = crypto.createHash('sha256')
      .update(req.ip + (req.get('user-agent') || ''))
      .digest('hex')
      .substring(0, 16);

    // Verify and rotate refresh token
    const result = await verifyAndRotateRefreshToken(refreshToken, {
      fingerprint: deviceFingerprint,
      ipAddress: req.ip,
      userAgent: req.get('user-agent')
    });

    if (!result) {
      return res.status(401).json({ error: 'Invalid or expired refresh token' });
    }

    // Generate new access token
    const accessToken = generateAccessToken(result.userId);

    // Set new tokens in secure cookies
    setAccessTokenCookie(res, accessToken);
    setRefreshTokenCookie(res, result.newRefreshToken);

    await auditLog('AUTH_TOKEN_REFRESH', req, res, {
      success: true,
      resource: 'token'
    });

    res.json({
      message: 'Token refreshed successfully'
      // Tokens are in httpOnly cookies
    });
  } catch (error) {
    res.status(500).json({ error: 'Token refresh failed' });
  }
});

// Logout (revoke refresh token)
router.post('/logout', async (req, res) => {
  try {
    // Get refresh token from cookie or body
    const refreshToken = req.cookies?.refresh_token || req.body.refreshToken;

    if (refreshToken) {
      await revokeRefreshToken(refreshToken);
    }

    // Clear authentication cookies
    clearAuthCookies(res);

    await auditLog('AUTH_LOGOUT', req, res, {
      success: true
    });

    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Logout failed' });
  }
});

module.exports = router;
