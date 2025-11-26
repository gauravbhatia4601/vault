/**
 * Main Application Controller with MongoDB Backend
 */

class App {
  constructor() {
    this.entries = [];
    this.currentEditId = null;
    this.clipboardTimer = null;
    this.searchTerm = '';
    this.sessionTimeout = null;
    this.sessionWarningTimeout = null;
    this.lastActivity = Date.now();
    this.SESSION_DURATION = 15 * 60 * 1000; // 15 minutes
    this.WARNING_TIME = 5 * 60 * 1000; // Warn at 5 minutes remaining
  }

  async init() {
    this.setupEventListeners();
    await this.checkAuthState();
    this.setupSessionTimeout();
    this.setupActivityTracking();
  }

  setupActivityTracking() {
    // Track user activity to reset session timeout
    const events = ['mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach(event => {
      document.addEventListener(event, () => {
        this.lastActivity = Date.now();
        this.resetSessionTimeout();
      }, { passive: true });
    });
  }

  setupSessionTimeout() {
    this.resetSessionTimeout();
  }

  resetSessionTimeout() {
    // Clear existing timeouts
    if (this.sessionTimeout) {
      clearTimeout(this.sessionTimeout);
    }
    if (this.sessionWarningTimeout) {
      clearTimeout(this.sessionWarningTimeout);
    }

    // Set warning timeout (5 minutes before expiration)
    this.sessionWarningTimeout = setTimeout(() => {
      this.showSessionWarning();
    }, this.SESSION_DURATION - this.WARNING_TIME);

    // Set session timeout
    this.sessionTimeout = setTimeout(() => {
      this.handleSessionTimeout();
    }, this.SESSION_DURATION);
  }

  showSessionWarning() {
    const timeRemaining = Math.ceil((this.SESSION_DURATION - this.WARNING_TIME) / 1000 / 60);
    this.showAlert(`⚠️ Session will expire in ${timeRemaining} minutes. Activity will reset the timer.`, 'warning', 10000);
  }

  handleSessionTimeout() {
    this.showAlert('🔒 Session expired. Please log in again.', 'info');
    // On timeout, clear the key for security
    this.handleLock(true);
  }

  setupEventListeners() {
    // Setup form
    const setupForm = document.getElementById('setup-form');
    if (setupForm) {
      setupForm.addEventListener('submit', (e) => this.handleSetup(e));
    }

    const setupPassword = document.getElementById('setup-password');
    if (setupPassword) {
      setupPassword.addEventListener('input', () => this.updatePasswordStrength());
    }

    // Login form
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
      loginForm.addEventListener('submit', (e) => this.handleLogin(e));
    }

    // Dashboard
    const searchInput = document.getElementById('search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => this.handleSearch(e));
    }

    const addBtn = document.getElementById('add-entry-btn');
    if (addBtn) {
      addBtn.addEventListener('click', () => this.showAddEntryModal());
    }

    const lockBtn = document.getElementById('lock-btn');
    if (lockBtn) {
      lockBtn.addEventListener('click', () => this.handleLock());
    }

    // Entry form
    const entryForm = document.getElementById('entry-form');
    if (entryForm) {
      entryForm.addEventListener('submit', (e) => this.handleEntrySave(e));
    }

    const closeModal = document.getElementById('close-modal');
    if (closeModal) {
      closeModal.addEventListener('click', () => this.closeModal());
    }

    const modalOverlay = document.getElementById('entry-modal');
    if (modalOverlay) {
      modalOverlay.addEventListener('click', (e) => {
        if (e.target === modalOverlay) {
          this.closeModal();
        }
      });
    }

    // Settings
    const settingsBtn = document.getElementById('settings-btn');
    if (settingsBtn) {
      settingsBtn.addEventListener('click', () => this.showSettingsModal());
    }

    const closeSettings = document.getElementById('close-settings');
    if (closeSettings) {
      closeSettings.addEventListener('click', () => this.closeSettingsModal());
    }

    const enableBiometricsBtn = document.getElementById('enable-biometrics-btn');
    if (enableBiometricsBtn) {
      enableBiometricsBtn.addEventListener('click', () => this.enableBiometrics());
    }

    const biometricRetryLink = document.getElementById('biometric-retry-link');
    if (biometricRetryLink) {
      biometricRetryLink.addEventListener('click', (e) => {
        e.preventDefault();
        this.loginWithBiometrics();
      });
    }

    // Check for WebAuthn support
    if (window.SimpleWebAuthnBrowser && SimpleWebAuthnBrowser.browserSupportsWebAuthn()) {
      const container = document.getElementById('biometric-container');
      if (container) container.style.display = 'block';
    }
  }

  async checkAuthState() {
    try {
      const status = await api.checkStatus();

      if (!status.isConfigured) {
        this.showScreen('setup');
        return;
      }

      // Check authentication state (tokens are in httpOnly cookies)
      const isAuthenticated = await api.checkAuthState();
      if (!isAuthenticated) {
        this.showScreen('login');
        return;
      }

      // User is authenticated - try to restore encryption key from localStorage
      // (for backward compatibility with existing sessions)
      try {
        const savedKey = localStorage.getItem('vault_key');
        if (savedKey) {
          const keyData = JSON.parse(savedKey);
          const key = await cryptoService.importKey(keyData);
          cryptoService.setKey(key);
          console.log('✓ Encryption key restored from localStorage');
          await this.showDashboard();
        } else {
          // No key in localStorage - user needs to login with password or biometrics
          // They can use biometrics if available, which will retrieve key from server
          console.log('No encryption key found - user needs to login');
          this.showScreen('login');
        }
      } catch (e) {
        // If key restoration fails, show login screen
        console.warn('Failed to restore encryption key:', e);
        this.showScreen('login');
      }
    } catch (error) {
      console.error('Error checking auth state:', error);
      this.showScreen('login');
    }
  }

  showScreen(screenName) {
    document.querySelectorAll('.screen').forEach(screen => {
      screen.classList.remove('active');
    });

    const screen = document.getElementById(`${screenName}-screen`);
    if (screen) {
      screen.classList.add('active');
    }
  }

  async handleSetup(e) {
    e.preventDefault();

    const password = document.getElementById('setup-password').value;
    const confirm = document.getElementById('setup-confirm').value;

    if (password !== confirm) {
      this.showAlert('Passwords do not match', 'error');
      return;
    }

    if (password.length < 8) {
      this.showAlert('Password must be at least 8 characters', 'error');
      return;
    }

    const submitBtn = e.target.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="spinner"></span> Setting up...';

    try {
      // Generate salt
      const salt = cryptoService.generateSalt();
      const saltBase64 = cryptoService.bufferToBase64(salt);

      // Derive encryption key
      const key = await cryptoService.deriveKey(password, salt);
      cryptoService.setKey(key);

      // Create auth test data
      const testData = 'auth_verification';
      const testIV = cryptoService.generateIV();
      const encryptedTest = await cryptoService.encrypt(testData, key, testIV);

      const authTest = {
        data: cryptoService.bufferToBase64(encryptedTest),
        iv: cryptoService.bufferToBase64(testIV)
      };

      // Send to backend (password will be hashed with bcrypt)
      await api.setup(password, saltBase64, authTest);

      // Save key to localStorage for persistence after page refresh
      try {
        const exported = await cryptoService.exportKey(key);
        localStorage.setItem('vault_key', JSON.stringify(exported));
      } catch (e) {
        // Failed to save key - non-critical
      }

      this.showAlert('✓ Master password set successfully! This cannot be changed.', 'success');
      setTimeout(() => this.showDashboard(), 1500);
    } catch (error) {
      this.showAlert(error.message || 'Setup failed', 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = '🚀 Create Master Password (Cannot Be Changed)';
    }
  }

  async handleLogin(e) {
    e.preventDefault();

    const password = document.getElementById('login-password').value;
    const submitBtn = e.target.querySelector('button[type="submit"]');

    if (!password) {
      this.showAlert('Please enter your password', 'error');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="spinner"></span> Verifying...';

    try {
      const data = await api.login(password);

      // Check if response has required fields
      if (!data || !data.salt || !data.authTest) {
        throw new Error('Invalid server response');
      }

      // Derive encryption key from password with backward compatibility
      const salt = new Uint8Array(cryptoService.base64ToBuffer(data.salt));
      let key = null;
      let decrypted = null;
      let decryptionSucceeded = false;
      
      // Try new iterations (600k) first - for users set up after security update
      try {
        key = await cryptoService.deriveKey(password, salt, 600000);
        decrypted = await cryptoService.decrypt(
          cryptoService.base64ToBuffer(data.authTest.data),
          key,
          new Uint8Array(cryptoService.base64ToBuffer(data.authTest.iv))
        );
        // Verify decrypted data matches expected value
        if (decrypted === 'auth_verification') {
          decryptionSucceeded = true;
        }
      } catch (error) {
        // If decryption fails with 600k, try old iterations (100k) for backward compatibility
        // This handles users who were set up before the security update
        try {
          key = await cryptoService.deriveKey(password, salt, 100000);
          decrypted = await cryptoService.decrypt(
            cryptoService.base64ToBuffer(data.authTest.data),
            key,
            new Uint8Array(cryptoService.base64ToBuffer(data.authTest.iv))
          );
          // Verify decrypted data matches expected value
          if (decrypted === 'auth_verification') {
            decryptionSucceeded = true;
          }
        } catch (fallbackError) {
          // Both attempts failed - password is incorrect or data is corrupted
          // Don't show the technical "Decryption failed" error to user
          throw new Error('Invalid password');
        }
      }

      // Final check - ensure decryption succeeded
      if (!decryptionSucceeded || !key || decrypted !== 'auth_verification') {
        throw new Error('Invalid password');
      }

      // Tokens are now in httpOnly cookies (set by server)
      // Set encryption key in memory
      cryptoService.setKey(key);
      
      // Verify localStorage is available before attempting to save
      if (typeof Storage === 'undefined' || !window.localStorage) {
        console.error('CRITICAL: localStorage is not available in this browser');
        this.showAlert('⚠️ Warning: localStorage is not available. Biometric login will not work.', 'warning');
      }

      // Key is now stored in memory only - NOT saved to localStorage for security
      // For biometric login, the key will be encrypted and stored server-side
      // associated with the WebAuthn credential, and retrieved securely when needed
      
      console.log('✓ Encryption key set in memory (not stored in localStorage for security)');
      
      document.getElementById('login-password').value = '';

      this.showAlert('Welcome back!', 'success');
      this.resetSessionTimeout(); // Reset session timeout on login
      await this.showDashboard();
    } catch (error) {
      // Show more specific error messages
      const errorMessage = error.message || 'Login failed';
      
      // Don't show technical decryption errors - show user-friendly message
      if (errorMessage.includes('Decryption failed') || 
          errorMessage.includes('Incorrect password') || 
          errorMessage.includes('Invalid password')) {
        this.showAlert('Incorrect password', 'error');
      } else if (errorMessage.includes('Invalid server response') || errorMessage.includes('Validation failed')) {
        // Check if it's a validation error with details
        if (error.data && error.data.errors) {
          const validationErrors = error.data.errors.map(e => e.message).join(', ');
          this.showAlert(`Validation error: ${validationErrors}`, 'error');
        } else {
          this.showAlert('Server error. Please try again.', 'error');
        }
      } else {
        // For any other error, show a generic message instead of technical details
        this.showAlert('Login failed. Please check your password and try again.', 'error');
      }
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = '🔓 Unlock';
    }
  }

  async showDashboard() {
    try {
      await this.loadEntries();
      this.showScreen('dashboard');
    } catch (error) {
      this.showAlert('Failed to load dashboard', 'error');
    }
  }

  async loadEntries() {
    try {
      const encryptedEntries = await api.getEntries();
      const key = cryptoService.getKey();

      if (!key) {
        this.showAlert('⚠️ Encryption key missing. Please logout and login again.', 'error');
        this.entries = [];
        this.renderEntries();
        return;
      }

      this.entries = [];
      for (const entry of encryptedEntries) {
        try {
          const decrypted = await cryptoService.decryptEntry(entry, key);
          this.entries.push({
            id: entry._id,
            title: decrypted.title,
            username: decrypted.username,
            password: decrypted.password,
            link: decrypted.link,
            createdAt: entry.createdAt
          });
        } catch (error) {
          // Failed to decrypt entry - skip it
        }
      }

      this.renderEntries();
    } catch (error) {
      throw error;
    }
  }

  renderEntries() {
    const container = document.getElementById('entries-container');
    const filtered = this.getFilteredEntries();

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">${this.searchTerm ? '🔍' : '🔐'}</div>
          <div class="empty-state-title">${this.searchTerm ? 'No results found' : 'No passwords yet'}</div>
          <div class="empty-state-text">
            ${this.searchTerm ? 'Try a different search term' : 'Click "Add Password" to create your first entry'}
          </div>
        </div>
      `;
      return;
    }

    const entriesHTML = filtered.map(entry => this.renderEntryCard(entry)).join('');
    container.innerHTML = `<div class="entries-grid">${entriesHTML}</div>`;

    // Attach event listeners
    filtered.forEach(entry => {
      const card = document.getElementById(`entry-${entry.id}`);
      if (card) {
        const copyBtn = card.querySelector('.copy-btn');
        const editBtn = card.querySelector('.edit-btn');
        const deleteBtn = card.querySelector('.delete-btn');

        if (copyBtn) {
          copyBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.copyPassword(entry.password, copyBtn);
          });
        }

        if (editBtn) {
          editBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.showEditEntryModal(entry);
          });
        }

        if (deleteBtn) {
          deleteBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.deleteEntry(entry.id, entry.title);
          });
        }
      }
    });
  }

  renderEntryCard(entry) {
    const maskedPassword = '•'.repeat(Math.min(entry.password.length, 16));
    const usernameHTML = entry.username && entry.username.trim()
      ? `<div class="entry-username">
           <span class="username-label">👤</span>
           <span class="username-text">${this.escapeHTML(entry.username)}</span>
         </div>`
      : '';
    const linkHTML = entry.link && entry.link.trim()
      ? `<a href="${this.escapeHTML(entry.link)}" target="_blank" rel="noopener noreferrer" class="entry-link" onclick="event.stopPropagation()">
           🔗 ${this.escapeHTML(this.truncateURL(entry.link))}
         </a>`
      : '';

    return `
      <div class="entry-card" id="entry-${entry.id}">
        <div class="entry-header">
          <h3 class="entry-title">${this.escapeHTML(entry.title)}</h3>
          <div class="entry-actions">
            <button class="btn btn-icon btn-secondary edit-btn" title="Edit">✏️</button>
            <button class="btn btn-icon btn-danger delete-btn" title="Delete">🗑️</button>
          </div>
        </div>
        ${usernameHTML}
        <div class="entry-password">
          <span class="password-masked">${maskedPassword}</span>
          <button class="btn btn-sm btn-primary copy-btn">📋 Copy</button>
        </div>
        ${linkHTML}
      </div>
    `;
  }

  getFilteredEntries() {
    if (!this.searchTerm) return this.entries;

    const term = this.searchTerm.toLowerCase();
    return this.entries.filter(entry =>
      entry.title.toLowerCase().includes(term) ||
      (entry.username && entry.username.toLowerCase().includes(term)) ||
      (entry.link && entry.link.toLowerCase().includes(term))
    );
  }

  handleSearch(e) {
    this.searchTerm = e.target.value;
    this.renderEntries();
  }

  showAddEntryModal() {
    this.currentEditId = null;
    document.getElementById('modal-title').textContent = 'Add New Password';
    document.getElementById('entry-form').reset();
    document.getElementById('save-entry-btn').textContent = '💾 Save Password';
    document.getElementById('entry-modal').classList.add('active');
  }

  showEditEntryModal(entry) {
    this.currentEditId = entry.id;
    document.getElementById('modal-title').textContent = 'Edit Password';
    document.getElementById('entry-title').value = entry.title;
    document.getElementById('entry-username').value = entry.username || '';
    document.getElementById('entry-password').value = entry.password;
    document.getElementById('entry-link').value = entry.link || '';
    document.getElementById('save-entry-btn').textContent = '💾 Update Password';
    document.getElementById('entry-modal').classList.add('active');
  }

  closeModal() {
    document.getElementById('entry-modal').classList.remove('active');
    document.getElementById('entry-form').reset();
    this.currentEditId = null;
  }

  async handleEntrySave(e) {
    e.preventDefault();

    const title = document.getElementById('entry-title').value.trim();
    const username = document.getElementById('entry-username').value.trim();
    const password = document.getElementById('entry-password').value;
    const link = document.getElementById('entry-link').value.trim();

    const submitBtn = e.target.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="spinner"></span> Saving...';

    try {
      const key = cryptoService.getKey();
      const encrypted = await cryptoService.encryptEntry({ title, username, password, link }, key);

      if (this.currentEditId) {
        await api.updateEntry(this.currentEditId, encrypted);
        this.showAlert('✓ Password updated successfully', 'success');
      } else {
        await api.createEntry(encrypted);
        this.showAlert('✓ Password added successfully', 'success');
      }

      this.closeModal();
      await this.loadEntries();
    } catch (error) {
      this.showAlert(error.message || 'Failed to save', 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = this.currentEditId ? '💾 Update Password' : '💾 Save Password';
    }
  }

  async deleteEntry(id, title) {
    if (!confirm(`Delete "${title}"?\n\nThis action cannot be undone.`)) {
      return;
    }

    try {
      await api.deleteEntry(id);
      this.showAlert('✓ Password deleted', 'success');
      await this.loadEntries();
    } catch (error) {
      this.showAlert('Failed to delete', 'error');
    }
  }

  async copyPassword(password, button) {
    try {
      // Check for secure context (HTTPS)
      if (!cryptoService.isSecureContext()) {
        this.showAlert('⚠️ Clipboard access requires HTTPS for security', 'warning');
        return;
      }

      // Request clipboard permission (if available)
      if (navigator.permissions && navigator.permissions.query) {
        try {
          const result = await navigator.permissions.query({ name: 'clipboard-write' });
          if (result.state === 'denied') {
            this.showAlert('Clipboard access denied. Please enable it in browser settings.', 'warning');
            return;
          }
        } catch (e) {
          // Permission API not available, continue
        }
      }

      await navigator.clipboard.writeText(password);

      const originalText = button.innerHTML;
      button.innerHTML = '✓ Copied!';
      button.classList.remove('btn-primary');
      button.classList.add('btn-success');

      if (this.clipboardTimer) {
        clearTimeout(this.clipboardTimer);
      }

      // Reduced timeout from 30s to 10s for better security
      this.clipboardTimer = setTimeout(async () => {
        try {
        await navigator.clipboard.writeText('');
        this.showAlert('🔒 Clipboard cleared for security', 'info');
        } catch (e) {
          // Clipboard clearing failed, but don't show error to user
        }
      }, 10000); // 10 seconds instead of 30

      setTimeout(() => {
        button.innerHTML = originalText;
        button.classList.remove('btn-success');
        button.classList.add('btn-primary');
      }, 2000);
    } catch (error) {
      this.showAlert('Failed to copy. Please check clipboard permissions.', 'error');
    }
  }



  // WebAuthn Methods
  showSettingsModal() {
    document.getElementById('settings-modal').classList.add('active');
    this.checkBiometricStatus();
    this.loadCredentials();
  }

  closeSettingsModal() {
    document.getElementById('settings-modal').classList.remove('active');
  }

  async checkBiometricStatus() {
    const statusEl = document.getElementById('biometric-status');
    if (!window.SimpleWebAuthnBrowser || !SimpleWebAuthnBrowser.browserSupportsWebAuthn()) {
      statusEl.textContent = '❌ Your device does not support biometric authentication.';
      document.getElementById('enable-biometrics-btn').disabled = true;
      return;
    }

    statusEl.textContent = '✓ Your device supports biometric authentication.';
  }

  async enableBiometrics() {
    const btn = document.getElementById('enable-biometrics-btn');
    const statusEl = document.getElementById('biometric-status');

    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Registering...';

    try {
      // 1. Get options from server
      const options = await api.getRegistrationOptions();

      // 2. Pass options to browser
      const registrationJSON = await SimpleWebAuthnBrowser.startRegistration(options);

      // 3. Send response to server with master key for secure storage
      const key = cryptoService.getKey();
      if (!key) {
        throw new Error('Encryption key not available. Please ensure you are logged in.');
      }
      
      // Export key to JWK format for server-side encryption
      const exportedKey = await cryptoService.exportKey(key);
      const masterKeyJWK = JSON.stringify(exportedKey);
      
      const verification = await api.verifyRegistration(registrationJSON, masterKeyJWK);

      if (verification && verification.verified) {
        // Key is now stored securely on server, encrypted with WebAuthn credential
        // No need to store in localStorage anymore
        
        this.showAlert('✓ Biometric authentication enabled!', 'success');
        statusEl.textContent = '✓ Biometric authentication enabled successfully.';
        setTimeout(() => this.closeSettingsModal(), 2000);
      } else {
        throw new Error('Verification failed');
      }
    } catch (error) {
      this.showAlert('Failed to enable biometrics: ' + error.message, 'error');
      statusEl.textContent = '❌ Registration failed. Please try again.';
    } finally {
      btn.disabled = false;
      btn.innerHTML = '👆 Enable Biometric Login';
    }
  }

  async loadCredentials() {
    try {
      const credentials = await api.getCredentials();
      const container = document.getElementById('credentials-section');
      const list = document.getElementById('credentials-list');

      if (credentials.length > 0) {
        container.style.display = 'block';
        list.innerHTML = credentials.map(cred => `
          <div class="credential-item" style="display: flex; justify-content: space-between; align-items: center; padding: 0.75rem; background: rgba(255,255,255,0.05); border-radius: 8px; margin-bottom: 0.5rem;">
            <div>
              <div style="font-weight: 500;">${cred.deviceType === 'singleDevice' ? 'This Device' : 'Cross-Platform'}</div>
              <div style="font-size: 0.8rem; color: var(--text-muted);">Added: ${new Date(cred.created).toLocaleDateString()}</div>
            </div>
            <button class="btn btn-sm btn-danger" onclick="window.app.deleteCredential('${cred.id}')">Remove</button>
          </div>
        `).join('');
      } else {
        container.style.display = 'none';
      }
    } catch (error) {
      // Failed to load credentials
    }
  }

  async deleteCredential(id) {
    if (!confirm('Remove this biometric login method?')) return;

    try {
      await api.deleteCredential(id);
      this.loadCredentials();

      // If no credentials left, clear local key
      const credentials = await api.getCredentials();
      if (credentials.length === 0) {
        localStorage.removeItem('vault_key');
      }
    } catch (error) {
      this.showAlert('Failed to remove credential', 'error');
    }
  }

  async loginWithBiometrics() {
    // Check if user is already logged in - if so, don't need biometric login
    if (api.token && cryptoService.getKey()) {
      console.log('User is already logged in, skipping biometric login');
      return;
    }

    // No need to check localStorage - key will come from server after biometric verification
    // This is more secure as key is encrypted server-side and only sent over HTTPS

    // Don't disable the main login form, just show status
    const statusEl = document.getElementById('biometric-retry-link');
    const originalText = statusEl ? statusEl.textContent : '';

    if (statusEl) statusEl.textContent = 'Scanning...';

    try {
      // 1. Get options from server
      const options = await api.getAuthenticationOptions();

      // 2. Pass options to browser
      const authenticationJSON = await SimpleWebAuthnBrowser.startAuthentication(options);

      // 3. Send response to server
      const data = await api.verifyAuthentication(authenticationJSON);

      if (data.verified) {
        // We need to decrypt the key using the password... wait.
        // WebAuthn replaces the password for authentication, but we still need the encryption key to decrypt the data.
        // The current architecture derives the key from the password.
        // If we log in with biometrics, we don't have the password.
        // WE NEED TO STORE THE ENCRYPTION KEY SECURELY OR WRAP IT.

        // CRITICAL: The current architecture relies on `deriveKey(password, salt)`.
        // Without the password, we cannot derive the key.
        // To support biometric login, we must store the encryption key (wrapped) on the server or in local storage (encrypted with a key from WebAuthn? No, WebAuthn signs challenges).

        // Standard approach for password managers with biometrics:
        // 1. When enabling biometrics (while logged in), we have the key.
        // 2. We can store the key in `localStorage` but that's insecure.
        // 3. Or we can use the WebAuthn PRF extension (complex, not widely supported).
        // 4. Or we can assume that if the user is on a trusted device (biometrics), we can store the key in `localStorage` (maybe encrypted with a device-specific key? No, JS doesn't have access to device keys easily).

        // Let's re-read the user request: "It should be so smooth that user doesn't have to expereience the delay."

        // If I cannot derive the key, I cannot show the passwords.
        // I need to store the `masterKey` (derived from password) in `localStorage` when the user logs in with password.
        // But `localStorage` is cleared on logout.

        // Wait, if I use biometrics, I am effectively saying "I trust this user on this device".
        // I can store the `masterKey` in `localStorage` (or IndexedDB) but that exposes it to XSS.
        // However, this is a client-side app. The key is already in memory.

        // PROPOSED SOLUTION for this architecture:
        // When enabling biometrics, we encrypt the `masterKey` with a random key, and store that random key in `localStorage`.
        // Wait, that doesn't help.

        // Actually, for this specific project (simple password manager), we might have to accept storing the key in localStorage if biometrics are enabled.
        // OR, we can just use the biometrics to "unlock" the app if the key is already in memory (e.g. session timeout).
        // BUT the user wants to "log in" with it.

        // Let's look at how Bitwarden does it: They store the encryption key in the device's secure storage (Keychain/Keystore) which is accessible via native apps. For web, it's harder.
        // For a web app, we can't easily access secure storage.

        // However, we can use a trick:
        // When the user logs in with password, we save the `masterKey` (or the password) in `localStorage` BUT we only do this if the user opts in to "Remember me" or "Biometrics".
        // AND we should probably encrypt it? But with what?

        // Let's keep it simple for now:
        // 1. When enabling biometrics, we save the `masterKey` (as a JWK or base64) in `localStorage` under a specific key, e.g., `vault_key`.
        // 2. When logging in with biometrics, if successful, we retrieve `vault_key` from `localStorage`.
        // 3. If `vault_key` is missing (e.g. cleared cache), we prompt for password.

        // Security Note: This means anyone with access to the browser's localStorage can decrypt the data.
        // But physical access to the unlocked device is required for biometrics anyway.
        // The risk is XSS.

        // I will implement this "store key in localStorage" approach for the "smooth" experience, but I will add a warning or comment.
        // Actually, I should probably encrypt the key in localStorage with a random key that is stored... nowhere?

        // Let's stick to the simplest working solution for this context:
        // Store the derived key in localStorage when enabling biometrics.

        // Tokens are now in httpOnly cookies (set by server)
        // Retrieve key from server response (securely encrypted and decrypted server-side)
        if (data.masterKeyJWK) {
          try {
            // Key is sent from server after successful biometric verification
            // It was encrypted with credential-specific key and decrypted server-side
            const keyData = typeof data.masterKeyJWK === 'string' 
              ? JSON.parse(data.masterKeyJWK) 
              : data.masterKeyJWK;
            
            console.log('Biometric login - Importing key from server response');
            const key = await cryptoService.importKey(keyData);
            cryptoService.setKey(key);
            console.log('Biometric login - Key imported successfully from server');
            
            // Key is now in memory only - NOT stored in localStorage for security
            // It will be cleared when user logs out or session expires
            
            this.showAlert('Welcome back!', 'success');
            await this.showDashboard();
          } catch (e) {
            console.error('Biometric login - Failed to import key from server:', e);
            this.showAlert('⚠️ Encryption key error. Please login with password to re-sync your key.', 'warning');
            this.showScreen('login');
          }
        } else {
          // Key not provided by server - credential may not have encrypted key stored
          console.warn('Biometric login - Master key not provided by server');
          console.warn('This credential may not have been set up with key encryption. Please re-enable biometrics.');
          this.showAlert('⚠️ Encryption key not available for this credential. Please re-enable biometrics or login with password.', 'warning');
          this.showScreen('login');
        }
      } else {
        throw new Error('Verification failed');
      }
    } catch (error) {
      // Don't show alert for cancellation
      if (error.name !== 'NotAllowedError' && error.message.indexOf('The operation was aborted') === -1) {
        this.showAlert('Biometric login failed', 'error');
      }
    } finally {
      if (statusEl) statusEl.textContent = '👆 Use Biometrics';
    }
  }

  handleLock(clearKey = false) {
    // Clear session timeout
    if (this.sessionTimeout) {
      clearTimeout(this.sessionTimeout);
    }
    if (this.sessionWarningTimeout) {
      clearTimeout(this.sessionWarningTimeout);
    }

    api.logout();
    
    // Clear encryption key from memory
    cryptoService.clearKey();
    
    // Don't clear key from localStorage on lock - keep it for biometric login
    // Only clear on explicit logout or if user requests it
    // This allows biometric login to work after locking
    if (clearKey) {
      localStorage.removeItem('vault_key');
      console.log('Encryption key cleared from localStorage (explicit clear requested)');
    } else {
      console.log('Encryption key kept in localStorage for biometric login');
    }

    this.showAlert('🔒 App locked', 'info');
    this.showScreen('login');

    // Do NOT auto-trigger biometrics when user explicitly locks the app
    // Biometrics should only be triggered on page load or session timeout, not on manual lock
  }

  updatePasswordStrength() {
    const password = document.getElementById('setup-password').value;
    const strengthFill = document.querySelector('.strength-fill');
    const strengthText = document.querySelector('.strength-text');

    if (!strengthFill || !strengthText) return;

    let strength = 0;
    let label = 'Weak';
    let className = 'weak';

    if (password.length >= 8) strength++;
    if (password.length >= 12) strength++;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) strength++;
    if (/\d/.test(password)) strength++;
    if (/[^a-zA-Z0-9]/.test(password)) strength++;

    if (strength >= 4) {
      label = 'Strong';
      className = 'strong';
    } else if (strength >= 2) {
      label = 'Medium';
      className = 'medium';
    }

    strengthFill.className = `strength-fill ${className}`;
    strengthText.textContent = label;
  }

  showAlert(message, type = 'info') {
    const existing = document.querySelector('.alert');
    if (existing) existing.remove();

    const alert = document.createElement('div');
    alert.className = `alert alert-${type}`;

    const icon = type === 'error' ? '❌' : type === 'success' ? '✓' : 'ℹ️';
    alert.innerHTML = `<span style="font-size: 1.25rem;">${icon}</span><span>${this.escapeHTML(message)}</span>`;

    document.body.appendChild(alert);

    setTimeout(() => {
      alert.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
      alert.style.opacity = '0';
      alert.style.transform = 'translateX(100px)';
      setTimeout(() => alert.remove(), 300);
    }, 4000);
  }

  escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  truncateURL(url) {
    if (url.length <= 45) return url;
    return url.substring(0, 42) + '...';
  }
}

// Initialize app
window.app = new App();
document.addEventListener('DOMContentLoaded', () => window.app.init());
