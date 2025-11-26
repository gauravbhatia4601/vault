const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { createBackup, restoreBackup, verifyBackupIntegrity } = require('../utils/backup');
const { auditLog } = require('../middleware/audit');
const { validateRequestSize } = require('../utils/validation');

/**
 * Create encrypted backup
 */
router.post('/create', 
  auth,
  validateRequestSize(),
  async (req, res) => {
  try {
    const backup = await createBackup(req.userId);
    
    await auditLog('ENTRY_BACKUP_CREATE', req, res, {
      success: true,
      resource: 'backup',
      metadata: {
        entryCount: backup.metadata.entryCount
      }
    });
    
    res.json({
      message: 'Backup created successfully',
      backup: backup.backup,
      integrityHash: backup.integrityHash,
      metadata: backup.metadata,
      // IMPORTANT: The backup key is returned separately and must be stored securely by the user
      // The server does NOT store this key
      backupKey: backup.key
    });
  } catch (error) {
    await auditLog('ENTRY_BACKUP_CREATE', req, res, {
      success: false,
      errorMessage: error.message
    });
    res.status(500).json({ error: 'Failed to create backup' });
  }
});

/**
 * Verify backup integrity
 */
router.post('/verify',
  auth,
  validateRequestSize(10 * 1024 * 1024), // 10MB limit
  async (req, res) => {
  try {
    const { backup, integrityHash } = req.body;
    
    if (!backup || !integrityHash) {
      return res.status(400).json({ error: 'Backup and integrity hash required' });
    }
    
    const isValid = verifyBackupIntegrity(backup, integrityHash);
    
    res.json({
      valid: isValid,
      message: isValid ? 'Backup integrity verified' : 'Backup integrity check failed'
    });
  } catch (error) {
    res.status(500).json({ error: 'Backup verification failed' });
  }
});

/**
 * Restore backup (returns decrypted data - user must import manually)
 */
router.post('/restore',
  auth,
  validateRequestSize(10 * 1024 * 1024), // 10MB limit
  async (req, res) => {
  try {
    const { backup, backupKey } = req.body;
    
    if (!backup || !backupKey) {
      return res.status(400).json({ error: 'Backup and backup key required' });
    }
    
    const restoredData = await restoreBackup(backup, backupKey);
    
    await auditLog('ENTRY_BACKUP_RESTORE', req, res, {
      success: true,
      resource: 'backup',
      metadata: {
        entryCount: restoredData.entries?.length || 0
      }
    });
    
    res.json({
      message: 'Backup restored successfully',
      data: restoredData
    });
  } catch (error) {
    await auditLog('ENTRY_BACKUP_RESTORE', req, res, {
      success: false,
      errorMessage: error.message
    });
    res.status(500).json({ error: 'Failed to restore backup' });
  }
});

module.exports = router;

