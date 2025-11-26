const crypto = require('crypto');

/**
 * Secure key encryption utilities for WebAuthn-based key storage
 * Encrypts the master encryption key using a key derived from WebAuthn credential ID
 */

const ALGORITHM = 'aes-256-gcm';
const KEY_LENGTH = 32; // 256 bits
const IV_LENGTH = 16;
const SALT_LENGTH = 16;
const PBKDF2_ITERATIONS = 100000;

/**
 * Derive encryption key from WebAuthn credential ID
 * Uses credential ID + server secret + salt to create a unique key per credential
 */
function deriveEncryptionKey(credentialId, serverSecret, salt) {
  const combined = credentialId + serverSecret;
  return crypto.pbkdf2Sync(
    combined,
    salt,
    PBKDF2_ITERATIONS,
    KEY_LENGTH,
    'sha256'
  );
}

/**
 * Encrypt master key for storage with WebAuthn credential
 * @param {string} masterKeyJWK - Master encryption key in JWK format (JSON string)
 * @param {string} credentialId - WebAuthn credential ID
 * @returns {Object} Encrypted key data with IV and salt
 */
function encryptMasterKey(masterKeyJWK, credentialId) {
  const serverSecret = process.env.WEBAUTHN_KEY_SECRET || process.env.JWT_SECRET || 'fallback_secret';
  
  // Generate salt and IV
  const salt = crypto.randomBytes(SALT_LENGTH);
  const iv = crypto.randomBytes(IV_LENGTH);
  
  // Derive encryption key from credential ID
  const encryptionKey = deriveEncryptionKey(credentialId, serverSecret, salt);
  
  // Encrypt the master key
  const cipher = crypto.createCipheriv(ALGORITHM, encryptionKey, iv);
  const encrypted = Buffer.concat([
    cipher.update(masterKeyJWK, 'utf8'),
    cipher.final()
  ]);
  const authTag = cipher.getAuthTag();
  
  return {
    data: Buffer.concat([encrypted, authTag]).toString('base64'),
    iv: iv.toString('base64'),
    salt: salt.toString('base64')
  };
}

/**
 * Decrypt master key using WebAuthn credential ID
 * @param {Object} encryptedData - Encrypted key data {data, iv, salt}
 * @param {string} credentialId - WebAuthn credential ID
 * @returns {string} Decrypted master key in JWK format (JSON string)
 */
function decryptMasterKey(encryptedData, credentialId) {
  const serverSecret = process.env.WEBAUTHN_KEY_SECRET || process.env.JWT_SECRET || 'fallback_secret';
  
  // Parse encrypted data
  const encryptedBuffer = Buffer.from(encryptedData.data, 'base64');
  const iv = Buffer.from(encryptedData.iv, 'base64');
  const salt = Buffer.from(encryptedData.salt, 'base64');
  
  // Extract auth tag (last 16 bytes) and encrypted data
  const authTag = encryptedBuffer.slice(-16);
  const encrypted = encryptedBuffer.slice(0, -16);
  
  // Derive decryption key
  const decryptionKey = deriveEncryptionKey(credentialId, serverSecret, salt);
  
  // Decrypt
  const decipher = crypto.createDecipheriv(ALGORITHM, decryptionKey, iv);
  decipher.setAuthTag(authTag);
  
  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final()
  ]);
  
  return decrypted.toString('utf8');
}

module.exports = {
  encryptMasterKey,
  decryptMasterKey
};

