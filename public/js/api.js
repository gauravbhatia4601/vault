/**
 * API Service - Connects to MongoDB Backend
 */

const API_BASE = window.location.origin + '/api';

class APIService {
  constructor() {
    this.token = localStorage.getItem('auth_token');
  }

  async request(endpoint, options = {}) {
    const config = {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers
      },
      ...options
    };

    if (this.token && !endpoint.includes('/auth/')) {
      config.headers['Authorization'] = `Bearer ${this.token}`;
    }

    try {
      const response = await fetch(`${API_BASE}${endpoint}`, config);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Request failed');
      }

      return data;
    } catch (error) {
      throw error;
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

    this.token = data.token;
    localStorage.setItem('auth_token', data.token);
    return data;
  }

  async login(password) {
    const data = await this.request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password })
    });

    this.token = data.token;
    localStorage.setItem('auth_token', data.token);
    return data;
  }

  async verifyToken() {
    return await this.request('/auth/verify');
  }

  logout() {
    this.token = null;
    localStorage.removeItem('auth_token');
    cryptoService.clearKey();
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
