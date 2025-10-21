/**
 * Main Application Controller with MongoDB Backend
 */

class App {
  constructor() {
    this.entries = [];
    this.currentEditId = null;
    this.clipboardTimer = null;
    this.searchTerm = '';
  }

  async init() {
    console.log('%c🔐 Vault v2.0 - Secure Password Manager', 'color: #667eea; font-size: 18px; font-weight: bold;');
    console.log('%c⚠️ Master Password CANNOT be changed once set', 'color: #f59e0b; font-weight: bold;');

    this.setupEventListeners();
    await this.checkAuthState();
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
  }

  async checkAuthState() {
    try {
      const status = await api.checkStatus();

      if (!status.isConfigured) {
        this.showScreen('setup');
      } else if (!api.token) {
        this.showScreen('login');
      } else {
        const tokenValid = await api.verifyToken();
        if (tokenValid.valid) {
          await this.showDashboard();
        } else {
          this.showScreen('login');
        }
      }
    } catch (error) {
      console.error('Auth check error:', error);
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

      this.showAlert('✓ Master password set successfully! This cannot be changed.', 'success');
      setTimeout(() => this.showDashboard(), 1500);
    } catch (error) {
      console.error('Setup error:', error);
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

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="spinner"></span> Verifying...';

    try {
      const data = await api.login(password);

      // Derive encryption key from password
      const salt = new Uint8Array(cryptoService.base64ToBuffer(data.salt));
      const key = await cryptoService.deriveKey(password, salt);

      // Verify by decrypting auth test
      const decrypted = await cryptoService.decrypt(
        cryptoService.base64ToBuffer(data.authTest.data),
        key,
        new Uint8Array(cryptoService.base64ToBuffer(data.authTest.iv))
      );

      if (decrypted !== 'auth_verification') {
        throw new Error('Invalid password');
      }

      cryptoService.setKey(key);
      document.getElementById('login-password').value = '';

      this.showAlert('✓ Welcome back!', 'success');
      await this.showDashboard();
    } catch (error) {
      console.error('Login error:', error);
      this.showAlert('Incorrect password', 'error');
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
      console.error('Dashboard error:', error);
      this.showAlert('Failed to load dashboard', 'error');
    }
  }

  async loadEntries() {
    try {
      const encryptedEntries = await api.getEntries();
      const key = cryptoService.getKey();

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
          console.error('Failed to decrypt entry:', entry._id);
        }
      }

      this.renderEntries();
    } catch (error) {
      console.error('Load entries error:', error);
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
      console.error('Save error:', error);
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
      console.error('Delete error:', error);
      this.showAlert('Failed to delete', 'error');
    }
  }

  async copyPassword(password, button) {
    try {
      await navigator.clipboard.writeText(password);

      const originalText = button.innerHTML;
      button.innerHTML = '✓ Copied!';
      button.classList.remove('btn-primary');
      button.classList.add('btn-success');

      if (this.clipboardTimer) {
        clearTimeout(this.clipboardTimer);
      }

      this.clipboardTimer = setTimeout(async () => {
        await navigator.clipboard.writeText('');
        this.showAlert('🔒 Clipboard cleared for security', 'info');
      }, 30000);

      setTimeout(() => {
        button.innerHTML = originalText;
        button.classList.remove('btn-success');
        button.classList.add('btn-primary');
      }, 2000);
    } catch (error) {
      this.showAlert('Failed to copy', 'error');
    }
  }

  handleLock() {
    api.logout();
    this.showAlert('🔒 App locked', 'info');
    this.showScreen('login');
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
const app = new App();
document.addEventListener('DOMContentLoaded', () => app.init());
