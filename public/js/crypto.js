/**
 * Client-side Crypto Service
 * Handles all encryption/decryption in the browser
 */

class CryptoService {
  constructor() {
    this.algorithm = 'AES-GCM';
    this.keyLength = 256;
    this.iterations = 100000;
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

  async deriveKey(password, salt) {
    const encoder = new TextEncoder();
    const passwordBuffer = encoder.encode(password);

    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      passwordBuffer,
      { name: 'PBKDF2' },
      false,
      ['deriveBits', 'deriveKey']
    );

    const key = await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: salt,
        iterations: this.iterations,
        hash: 'SHA-256'
      },
      keyMaterial,
      { name: this.algorithm, length: this.keyLength },
      false,
      ['encrypt', 'decrypt']
    );

    return key;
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
    this.currentKey = null;
  }
}

const cryptoService = new CryptoService();
