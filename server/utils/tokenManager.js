const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const RefreshToken = require('../models/RefreshToken');

/**
 * Generate access token (short-lived)
 */
function generateAccessToken(userId) {
  return jwt.sign(
    { userId, type: 'access' },
    process.env.JWT_SECRET,
    { 
      expiresIn: '15m',
      algorithm: 'HS256'
    }
  );
}

/**
 * Generate refresh token (long-lived)
 */
function generateRefreshToken() {
  return crypto.randomBytes(64).toString('hex');
}

/**
 * Create and save refresh token
 */
async function createRefreshToken(userId, deviceInfo = {}) {
  const token = generateRefreshToken();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

  const refreshToken = new RefreshToken({
    userId,
    token,
    deviceFingerprint: deviceInfo.fingerprint,
    ipAddress: deviceInfo.ipAddress,
    userAgent: deviceInfo.userAgent,
    expiresAt
  });

  await refreshToken.save();
  return token;
}

/**
 * Verify and rotate refresh token
 */
async function verifyAndRotateRefreshToken(token, deviceInfo = {}) {
  const refreshToken = await RefreshToken.findOne({
    token,
    revoked: false,
    expiresAt: { $gt: new Date() }
  });

  if (!refreshToken) {
    return null;
  }

  // Revoke old token
  refreshToken.revoked = true;
  refreshToken.revokedAt = new Date();
  await refreshToken.save();

  // Create new refresh token (token rotation)
  const newToken = await createRefreshToken(refreshToken.userId, deviceInfo);

  return {
    userId: refreshToken.userId,
    newRefreshToken: newToken
  };
}

/**
 * Revoke refresh token
 */
async function revokeRefreshToken(token) {
  const refreshToken = await RefreshToken.findOne({ token });
  if (refreshToken) {
    refreshToken.revoked = true;
    refreshToken.revokedAt = new Date();
    await refreshToken.save();
  }
}

/**
 * Revoke all refresh tokens for a user
 */
async function revokeAllUserTokens(userId) {
  await RefreshToken.updateMany(
    { userId, revoked: false },
    { 
      revoked: true,
      revokedAt: new Date()
    }
  );
}

/**
 * Check if token is blacklisted
 */
async function isTokenBlacklisted(token) {
  const refreshToken = await RefreshToken.findOne({
    token,
    revoked: true
  });
  return !!refreshToken;
}

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  createRefreshToken,
  verifyAndRotateRefreshToken,
  revokeRefreshToken,
  revokeAllUserTokens,
  isTokenBlacklisted
};

