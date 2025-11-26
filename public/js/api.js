/**
 * API Service - Connects to MongoDB Backend
 */

const API_BASE = window.location.origin + '/api';

class APIService {
  constructor() {
    // Tokens are now in httpOnly cookies, not accessible via JavaScript
    // We track auth state via /auth/verify endpoint
    this.isAuthenticated = false;
    this.refreshing = false;
  }

  async request(endpoint, options = {}) {
    const config = {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers
      },
      credentials: 'include', // Include cookies in requests (required for httpOnly cookies)
      ...options
    };

    // Note: Tokens are in httpOnly cookies, so browser sends them automatically
    // We don't need to manually add Authorization header for cookie-based auth
    // But we keep it for backward compatibility with API clients that use Bearer tokens

    try {
      const response = await fetch(`${API_BASE}${endpoint}`, config);
      const data = await response.json();

      // If token expired, try to refresh (refresh token is in httpOnly cookie)
      if (response.status === 401 && !endpoint.includes('/auth/refresh') && !endpoint.includes('/auth/login') && !endpoint.includes('/auth/setup')) {
        const refreshed = await this.refreshAccessToken();
        if (refreshed) {
          // Retry original request (new token is in cookie)
          const retryResponse = await fetch(`${API_BASE}${endpoint}`, config);
          const retryData = await retryResponse.json();
          if (!retryResponse.ok) {
            throw new Error(retryData.error || 'Request failed');
          }
          return retryData;
        }
      }

      if (!response.ok) {
        // Handle validation errors which return { error: '...', errors: [...] }
        const errorMessage = data.error || data.message || 'Request failed';
        const error = new Error(errorMessage);
        error.status = response.status;
        error.data = data;
        throw error;
      }

      return data;
    } catch (error) {
      throw error;
    }
  }

  async refreshAccessToken() {
    if (this.refreshing) {
      // Wait for ongoing refresh
      return new Promise((resolve) => {
        const checkInterval = setInterval(() => {
          if (!this.refreshing) {
            clearInterval(checkInterval);
            resolve(this.isAuthenticated);
          }
        }, 100);
      });
    }

    this.refreshing = true;

    try {
      // Refresh token is in httpOnly cookie, so we don't need to send it in body
      // Server will read it from cookie
      const data = await this.request('/auth/refresh', {
        method: 'POST',
        body: JSON.stringify({}) // Empty body, token is in cookie
      });

      // Tokens are now in httpOnly cookies (set by server)
      // Verify auth state
      const verifyResult = await this.verifyToken();
      this.isAuthenticated = verifyResult.valid;

      this.refreshing = false;
      return this.isAuthenticated;
    } catch (error) {
      // Refresh failed, clear auth state
      this.isAuthenticated = false;
      this.refreshing = false;
      return false;
    }
  }

  // Auth endpoints
  async checkStatus() {
    return await this.request('/auth/status');
  }

  async setup(password, salt, authTest) {
    const data = await this.request('/auth/setup', {
      method: 'POST',
      body: JSON.stringify({ password, salt, authTest })
    });

    // Tokens are now in httpOnly cookies (set by server)
    // Verify auth state
    const verifyResult = await this.verifyToken();
    this.isAuthenticated = verifyResult.valid;
    
    return data;
  }

  async login(password) {
    const data = await this.request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password })
    });

    // Tokens are now in httpOnly cookies (set by server)
    // Verify auth state after successful login
    const verifyResult = await this.verifyToken();
    this.isAuthenticated = verifyResult.valid;
    
    return data;
  }

  /**
   * Verify authentication state (tokens are in httpOnly cookies)
   */
  async checkAuthState() {
    try {
      const verifyResult = await this.verifyToken();
      this.isAuthenticated = verifyResult.valid;
      return verifyResult.valid;
    } catch (error) {
      this.isAuthenticated = false;
      return false;
    }
  }

  async logout() {
    try {
      // Server will read refresh token from cookie and clear all auth cookies
      await this.request('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({}) // Empty body, token is in cookie
      });
    } catch (e) {
      // Ignore errors on logout
    }
    
    this.isAuthenticated = false;
    // Cookies are cleared by server
    // Don't clear vault_key here - it's needed for biometric login
    // vault_key will be cleared only on explicit logout or when user disables biometrics
    cryptoService.clearKey();
  }

  async verifyToken() {
    return await this.request('/auth/verify');
  }


  // WebAuthn endpoints
  async getRegistrationOptions() {
    return await this.request('/webauthn/register/options', { method: 'POST' });
  }

  async verifyRegistration(data, masterKeyJWK) {
    return await this.request('/webauthn/register/verify', {
      method: 'POST',
      body: JSON.stringify({
        body: data, // WebAuthn response
        masterKeyJWK: masterKeyJWK // Master key to encrypt and store
      })
    });
  }

  async getAuthenticationOptions() {
    return await this.request('/webauthn/login/options', { method: 'POST' });
  }

  async verifyAuthentication(data) {
    const response = await this.request('/webauthn/login/verify', {
      method: 'POST',
      body: JSON.stringify(data)
    });

    // Tokens are now in httpOnly cookies (set by server)
    // Verify auth state
    const verifyResult = await this.verifyToken();
    this.isAuthenticated = verifyResult.valid;

    return response;
  }

  async getCredentials() {
    return await this.request('/webauthn/credentials');
  }

  async deleteCredential(id) {
    return await this.request(`/webauthn/credentials/${id}`, { method: 'DELETE' });
  }

  // Entry endpoints
  async getEntries() {
    return await this.request('/entries');
  }

  async getEntry(id) {
    return await this.request(`/entries/${id}`);
  }

  async createEntry(entry) {
    return await this.request('/entries', {
      method: 'POST',
      body: JSON.stringify(entry)
    });
  }

  async updateEntry(id, entry) {
    return await this.request(`/entries/${id}`, {
      method: 'PUT',
      body: JSON.stringify(entry)
    });
  }

  async deleteEntry(id) {
    return await this.request(`/entries/${id}`, {
      method: 'DELETE'
    });
  }
}

const api = new APIService();
window.api = api;
