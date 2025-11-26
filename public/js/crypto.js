/**
 * Client-side Crypto Service
 * Handles all encryption/decryption in the browser
 */

class CryptoService {
  constructor() {
    this.algorithm = 'AES-GCM';
    this.keyLength = 256;
    this.iterations = 600000; // Increased to OWASP recommendation (600k iterations)
    this.saltLength = 16;
    this.ivLength = 12;
    this.currentKey = null;
  }

  generateSalt() {
    return crypto.getRandomValues(new Uint8Array(this.saltLength));
  }

  generateIV() {
    return crypto.getRandomValues(new Uint8Array(this.ivLength));
  }

  async deriveKey(password, salt, iterations = null) {
    const encoder = new TextEncoder();
    const passwordBuffer = encoder.encode(password);

    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      passwordBuffer,
      { name: 'PBKDF2' },
      false,
      ['deriveBits', 'deriveKey']
    );

    // Use provided iterations or default to current iterations
    const iterCount = iterations || this.iterations;

    const key = await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: salt,
        iterations: iterCount,
        hash: 'SHA-256'
      },
      keyMaterial,
      { name: this.algorithm, length: this.keyLength },
      true,
      ['encrypt', 'decrypt']
    );

    return key;
  }

  /**
   * Derive key with backward compatibility - tries both old and new iteration counts
   */
  async deriveKeyWithFallback(password, salt) {
    // Try new iterations first (600k)
    try {
      const key = await this.deriveKey(password, salt, this.iterations);
      return { key, iterations: this.iterations };
    } catch (error) {
      // If that fails, try old iterations (100k) for backward compatibility
      try {
        const key = await this.deriveKey(password, salt, 100000);
        return { key, iterations: 100000 };
      } catch (fallbackError) {
        throw new Error('Key derivation failed');
      }
    }
  }

  async encrypt(data, key, iv) {
    const encoder = new TextEncoder();
    const dataBuffer = encoder.encode(data);

    const encryptedData = await crypto.subtle.encrypt(
      { name: this.algorithm, iv: iv },
      key,
      dataBuffer
    );

    return encryptedData;
  }

  async decrypt(encryptedData, key, iv) {
    try {
      const decryptedBuffer = await crypto.subtle.decrypt(
        { name: this.algorithm, iv: iv },
        key,
        encryptedData
      );

      const decoder = new TextDecoder();
      return decoder.decode(decryptedBuffer);
    } catch (error) {
      throw new Error('Decryption failed');
    }
  }

  bufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  base64ToBuffer(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }

  async encryptEntry(entry, key) {
    const ivTitle = this.generateIV();
    const ivUsername = this.generateIV();
    const ivPassword = this.generateIV();
    const ivLink = this.generateIV();

    const encryptedTitle = await this.encrypt(entry.title || '', key, ivTitle);
    const encryptedUsername = await this.encrypt(entry.username || '', key, ivUsername);
    const encryptedPassword = await this.encrypt(entry.password || '', key, ivPassword);
    const encryptedLink = await this.encrypt(entry.link || '', key, ivLink);

    return {
      title: {
        encrypted: this.bufferToBase64(encryptedTitle),
        iv: this.bufferToBase64(ivTitle)
      },
      username: {
        encrypted: this.bufferToBase64(encryptedUsername),
        iv: this.bufferToBase64(ivUsername)
      },
      password: {
        encrypted: this.bufferToBase64(encryptedPassword),
        iv: this.bufferToBase64(ivPassword)
      },
      link: {
        encrypted: this.bufferToBase64(encryptedLink),
        iv: this.bufferToBase64(ivLink)
      }
    };
  }

  async decryptEntry(encryptedEntry, key) {
    const title = await this.decrypt(
      this.base64ToBuffer(encryptedEntry.title.encrypted),
      key,
      new Uint8Array(this.base64ToBuffer(encryptedEntry.title.iv))
    );

    const username = await this.decrypt(
      this.base64ToBuffer(encryptedEntry.username.encrypted),
      key,
      new Uint8Array(this.base64ToBuffer(encryptedEntry.username.iv))
    );

    const password = await this.decrypt(
      this.base64ToBuffer(encryptedEntry.password.encrypted),
      key,
      new Uint8Array(this.base64ToBuffer(encryptedEntry.password.iv))
    );

    const link = await this.decrypt(
      this.base64ToBuffer(encryptedEntry.link.encrypted),
      key,
      new Uint8Array(this.base64ToBuffer(encryptedEntry.link.iv))
    );

    return { title, username, password, link };
  }

  setKey(key) {
    this.currentKey = key;
  }

  getKey() {
    return this.currentKey;
  }

  clearKey() {
    // Zeroize key from memory (best effort)
    if (this.currentKey) {
      // Note: JavaScript doesn't guarantee memory zeroization, but we clear the reference
      // The actual key material is managed by the browser's Web Crypto API
      this.currentKey = null;
    }
  }

  /**
   * Zeroize sensitive data from memory (best effort)
   * Note: JavaScript doesn't guarantee memory zeroization, but we clear references
   */
  zeroizeBuffer(buffer) {
    if (buffer && buffer instanceof ArrayBuffer) {
      const view = new Uint8Array(buffer);
      // Attempt to overwrite (though JS may optimize this away)
      for (let i = 0; i < view.length; i++) {
        view[i] = 0;
      }
    }
  }

  async exportKey(key) {
    return await crypto.subtle.exportKey('jwk', key);
  }

  async importKey(jwk) {
    return await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: this.algorithm, length: this.keyLength },
      false,
      ['encrypt', 'decrypt']
    );
  }

  /**
   * Check if running in secure context (HTTPS)
   */
  isSecureContext() {
    return window.isSecureContext || location.protocol === 'https:';
  }
}

const cryptoService = new CryptoService();
