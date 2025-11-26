const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false
  },
  action: {
    type: String,
    required: true,
    enum: [
      'AUTH_LOGIN_SUCCESS',
      'AUTH_LOGIN_FAILURE',
      'AUTH_SETUP',
      'AUTH_LOGOUT',
      'AUTH_TOKEN_REFRESH',
      'AUTH_TOKEN_INVALID',
      'ENTRY_CREATE',
      'ENTRY_READ',
      'ENTRY_UPDATE',
      'ENTRY_DELETE',
      'ENTRY_BACKUP_CREATE',
      'ENTRY_BACKUP_RESTORE',
      'AUTHORIZATION_FAILURE',
      'RATE_LIMIT_EXCEEDED',
      'SECURITY_EVENT'
    ]
  },
  resource: {
    type: String,
    required: false
  },
  ipAddress: {
    type: String,
    required: true
  },
  userAgent: {
    type: String,
    required: false
  },
  requestFingerprint: {
    type: String,
    required: false
  },
  success: {
    type: Boolean,
    required: true,
    default: true
  },
  errorMessage: {
    type: String,
    required: false
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    required: false
  },
  timestamp: {
    type: Date,
    default: Date.now,
    required: true
    // Index is created below to avoid duplicate index warning
  }
}, {
  timestamps: false // We use custom timestamp field
});

// Indexes for efficient querying
auditLogSchema.index({ userId: 1, timestamp: -1 });
auditLogSchema.index({ action: 1, timestamp: -1 });
auditLogSchema.index({ ipAddress: 1, timestamp: -1 });
auditLogSchema.index({ timestamp: -1 }); // TTL index for log rotation

// TTL index - logs older than 90 days will be automatically deleted
auditLogSchema.index({ timestamp: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

module.exports = mongoose.model('AuditLog', auditLogSchema);

