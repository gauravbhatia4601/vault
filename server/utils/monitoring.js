const AuditLog = require('../models/AuditLog');

/**
 * Security monitoring utilities
 */

/**
 * Check for suspicious activity patterns
 */
async function detectSuspiciousActivity(userId, ipAddress, timeWindow = 15 * 60 * 1000) {
  try {
    const threshold = new Date(Date.now() - timeWindow);
    
    // Check for multiple failed login attempts
    const failedLogins = await AuditLog.countDocuments({
      userId: userId || null,
      ipAddress,
      action: 'AUTH_LOGIN_FAILURE',
      timestamp: { $gte: threshold }
    });

    if (failedLogins >= 5) {
      return {
        suspicious: true,
        type: 'BRUTE_FORCE_ATTEMPT',
        severity: 'HIGH',
        message: `Multiple failed login attempts (${failedLogins}) from IP ${ipAddress}`
      };
    }

    // Check for rate limit violations
    const rateLimitViolations = await AuditLog.countDocuments({
      ipAddress,
      action: 'RATE_LIMIT_EXCEEDED',
      timestamp: { $gte: threshold }
    });

    if (rateLimitViolations >= 10) {
      return {
        suspicious: true,
        type: 'RATE_LIMIT_ABUSE',
        severity: 'MEDIUM',
        message: `Multiple rate limit violations (${rateLimitViolations}) from IP ${ipAddress}`
      };
    }

    // Check for authorization failures
    const authFailures = await AuditLog.countDocuments({
      userId: userId || null,
      action: 'AUTHORIZATION_FAILURE',
      timestamp: { $gte: threshold }
    });

    if (authFailures >= 3) {
      return {
        suspicious: true,
        type: 'UNAUTHORIZED_ACCESS_ATTEMPT',
        severity: 'HIGH',
        message: `Multiple authorization failures (${authFailures}) for user ${userId}`
      };
    }

    return { suspicious: false };
  } catch (error) {
    console.error('Error detecting suspicious activity:', error.message);
    return { suspicious: false };
  }
}

/**
 * Get security statistics
 */
async function getSecurityStats(timeWindow = 24 * 60 * 60 * 1000) {
  try {
    const threshold = new Date(Date.now() - timeWindow);

    const stats = {
      totalEvents: await AuditLog.countDocuments({ timestamp: { $gte: threshold } }),
      failedLogins: await AuditLog.countDocuments({
        action: 'AUTH_LOGIN_FAILURE',
        timestamp: { $gte: threshold }
      }),
      successfulLogins: await AuditLog.countDocuments({
        action: 'AUTH_LOGIN_SUCCESS',
        timestamp: { $gte: threshold }
      }),
      rateLimitViolations: await AuditLog.countDocuments({
        action: 'RATE_LIMIT_EXCEEDED',
        timestamp: { $gte: threshold }
      }),
      authorizationFailures: await AuditLog.countDocuments({
        action: 'AUTHORIZATION_FAILURE',
        timestamp: { $gte: threshold }
      }),
      entryOperations: await AuditLog.countDocuments({
        action: { $in: ['ENTRY_CREATE', 'ENTRY_UPDATE', 'ENTRY_DELETE'] },
        timestamp: { $gte: threshold }
      })
    };

    return stats;
  } catch (error) {
    console.error('Error getting security stats:', error.message);
    return null;
  }
}

/**
 * Alert on security events
 */
async function alertOnSecurityEvent(event) {
  // In production, this would integrate with:
  // - Email notifications
  // - Slack/Discord webhooks
  // - SMS alerts
  // - Security Information and Event Management (SIEM) systems
  
  console.warn('🚨 Security Alert:', event);
  
  // Log critical security events
  if (event.severity === 'HIGH') {
    await AuditLog.create({
      userId: null,
      action: 'SECURITY_EVENT',
      resource: 'system',
      ipAddress: 'system',
      userAgent: 'system',
      success: false,
      errorMessage: event.message,
      metadata: event,
      timestamp: new Date()
    });
  }
}

module.exports = {
  detectSuspiciousActivity,
  getSecurityStats,
  alertOnSecurityEvent
};

