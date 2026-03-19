const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export const api = {
  async request(endpoint, options = {}) {
    const url = `${API_BASE_URL}${endpoint}`;
    const config = {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      ...options,
    };

    // Add token to headers if available
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    try {
      const response = await fetch(url, config);
      
      // Check if response is JSON
      let data;
      const contentType = response.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        data = await response.json();
      } else {
        const text = await response.text();
        throw new Error(`Server error: ${text || 'Unknown error'}`);
      }

      if (!response.ok) {
        // Log error for debugging
        console.error(`[API] Error ${response.status}:`, data);
        throw new Error(data.error || `Server error: ${response.status}`);
      }

      return data;
    } catch (error) {
      // Enhanced error handling
      if (error.name === 'TypeError' && error.message.includes('fetch')) {
        console.error('[API] Network error - Server may be down');
        throw new Error('Cannot connect to server. Please make sure the server is running.');
      }
      throw error;
    }
  },

  async signup(fullName, username, email, password) {
    return this.request('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ fullName, username, email, password }),
    });
  },

  async login(email, password) {
    return this.request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  async verifyToken() {
    return this.request('/auth/verify', {
      method: 'GET',
    });
  },

  // Content APIs
  async updateDescription(description) {
    return this.request('/content/description', {
      method: 'PUT',
      body: JSON.stringify({ description }),
    });
  },

  async getDescription() {
    return this.request('/content/description', {
      method: 'GET',
    });
  },

  async uploadReferencePhoto(imageBase64) {
    return this.request('/content/upload-reference-photo', {
      method: 'POST',
      body: JSON.stringify({ imageBase64 }),
    });
  },

  async removeReferencePhoto() {
    return this.request('/content/reference-photo', {
      method: 'DELETE',
    });
  },

  async generateContent() {
    return this.request('/content/generate', {
      method: 'POST',
    });
  },

  async generatePrompt() {
    return this.request('/content/generate-prompt', {
      method: 'POST',
    });
  },

  async approveAndGenerateImage(prompt) {
    return this.request('/content/approve-and-generate-image', {
      method: 'POST',
      body: JSON.stringify({ prompt }),
    });
  },

  async getLatestContent() {
    return this.request('/content/latest', {
      method: 'GET',
    });
  },

  async getContentHistory(page = 1, limit = 20) {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    return this.request(`/content/history?${params}`, {
      method: 'GET',
    });
  },

  async updateCaption(contentId, caption, hashtags) {
    return this.request(`/content/${contentId}/caption`, {
      method: 'PUT',
      body: JSON.stringify({ caption: caption ?? '', hashtags: hashtags ?? '' }),
    });
  },

  async getInstagramStatus() {
    return this.request('/instagram/status', { method: 'GET' });
  },

  async getInstagramConnectUrl() {
    return this.request('/instagram/connect', { method: 'GET' });
  },

  async getSettings() {
    return this.request('/content/settings', { method: 'GET' });
  },

  async updateSettings({ autoPosting }) {
    return this.request('/content/settings', {
      method: 'PUT',
      body: JSON.stringify({ autoPosting }),
    });
  },

  async postNow() {
    return this.request('/content/post-now', { method: 'POST' });
  },

};

