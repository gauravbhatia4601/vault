const mongoose = require('mongoose');

const refreshTokenSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  token: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  deviceFingerprint: {
    type: String,
    required: false
  },
  ipAddress: {
    type: String,
    required: false
  },
  userAgent: {
    type: String,
    required: false
  },
  expiresAt: {
    type: Date,
    required: true
    // Index is created below to avoid duplicate index warning
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  revoked: {
    type: Boolean,
    default: false,
    index: true
  },
  revokedAt: {
    type: Date,
    required: false
  }
}, {
  timestamps: false
});

// TTL index - tokens expire after 7 days
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Compound index for efficient lookups
refreshTokenSchema.index({ userId: 1, revoked: 1 });
refreshTokenSchema.index({ token: 1, revoked: 1 });

module.exports = mongoose.model('RefreshToken', refreshTokenSchema);

