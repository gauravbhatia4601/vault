const crypto = require('crypto');
const Entry = require('../models/Entry');
const User = require('../models/User');
const fs = require('fs').promises;
const path = require('path');

/**
 * Encrypted backup system for password entries
 */

/**
 * Generate backup encryption key (separate from user's encryption key)
 */
function generateBackupKey() {
  return crypto.randomBytes(32);
}

/**
 * Encrypt backup data
 */
async function encryptBackup(data, backupKey) {
  const algorithm = 'aes-256-gcm';
  const iv = crypto.randomBytes(16);
  
  const cipher = crypto.createCipheriv(algorithm, backupKey, iv);
  
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(data), 'utf8'),
    cipher.final()
  ]);
  
  const authTag = cipher.getAuthTag();
  
  return {
    encrypted: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64')
  };
}

/**
 * Decrypt backup data
 */
function decryptBackup(encryptedBackup, backupKey) {
  const algorithm = 'aes-256-gcm';
  
  const encrypted = Buffer.from(encryptedBackup.encrypted, 'base64');
  const iv = Buffer.from(encryptedBackup.iv, 'base64');
  const authTag = Buffer.from(encryptedBackup.authTag, 'base64');
  
  const decipher = crypto.createDecipheriv(algorithm, backupKey, iv);
  decipher.setAuthTag(authTag);
  
  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final()
  ]);
  
  return JSON.parse(decrypted.toString('utf8'));
}

/**
 * Create encrypted backup of all entries for a user
 */
async function createBackup(userId) {
  try {
    // Fetch all entries for user
    const entries = await Entry.find({ userId }).lean();
    
    // Fetch user data (without sensitive fields)
    const user = await User.findById(userId).select('-masterPasswordHash -currentChallenge').lean();
    
    const backupData = {
      version: '2.0',
      timestamp: new Date().toISOString(),
      userId: userId.toString(),
      entries: entries.map(entry => ({
        id: entry._id.toString(),
        title: entry.title,
        username: entry.username,
        password: entry.password,
        link: entry.link,
        createdAt: entry.createdAt,
        updatedAt: entry.updatedAt
      })),
      user: {
        id: user._id.toString(),
        createdAt: user.createdAt,
        updatedAt: user.updatedAt
      }
    };
    
    // Generate backup encryption key
    const backupKey = generateBackupKey();
    
    // Encrypt backup
    const encryptedBackup = await encryptBackup(backupData, backupKey);
    
    // Generate integrity hash
    const integrityHash = crypto
      .createHash('sha256')
      .update(JSON.stringify(encryptedBackup))
      .digest('hex');
    
    return {
      backup: encryptedBackup,
      key: backupKey.toString('base64'), // Return key separately (user must store securely)
      integrityHash,
      metadata: {
        version: backupData.version,
        timestamp: backupData.timestamp,
        entryCount: entries.length
      }
    };
  } catch (error) {
    throw new Error(`Backup creation failed: ${error.message}`);
  }
}

/**
 * Verify backup integrity
 */
function verifyBackupIntegrity(encryptedBackup, expectedHash) {
  const actualHash = crypto
    .createHash('sha256')
    .update(JSON.stringify(encryptedBackup))
    .digest('hex');
  
  return actualHash === expectedHash;
}

/**
 * Restore backup (decrypt and return data)
 */
async function restoreBackup(encryptedBackup, backupKeyBase64) {
  try {
    const backupKey = Buffer.from(backupKeyBase64, 'base64');
    
    if (backupKey.length !== 32) {
      throw new Error('Invalid backup key length');
    }
    
    const decryptedData = decryptBackup(encryptedBackup, backupKey);
    
    return decryptedData;
  } catch (error) {
    throw new Error(`Backup restoration failed: ${error.message}`);
  }
}

/**
 * Save backup to file (optional - for server-side backups)
 */
async function saveBackupToFile(backupData, filename) {
  try {
    const backupDir = path.join(process.cwd(), 'backups');
    
    // Create backups directory if it doesn't exist
    try {
      await fs.access(backupDir);
    } catch {
      await fs.mkdir(backupDir, { recursive: true });
    }
    
    const filePath = path.join(backupDir, filename);
    await fs.writeFile(filePath, JSON.stringify(backupData, null, 2), 'utf8');
    
    return filePath;
  } catch (error) {
    throw new Error(`Failed to save backup to file: ${error.message}`);
  }
}

module.exports = {
  createBackup,
  restoreBackup,
  verifyBackupIntegrity,
  saveBackupToFile,
  encryptBackup,
  decryptBackup
};

