import axios from 'axios';

// Create axios instance with base configuration
const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL || 'http://localhost:5000/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle token refresh and errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Token expired or invalid
      localStorage.removeItem('token');
      localStorage.removeItem('refreshToken');
      localStorage.removeItem('user');
      window.location.href = '/auth/login';
    }
    return Promise.reject(error);
  }
);

export const authAPI = {
  // Register a new citizen
  registerCitizen: async (userData) => {
    const response = await api.post('/auth/register/citizen', userData);
    return response.data;
  },

  // Login user
  login: async (credentials) => {
    const response = await api.post('/auth/login', credentials);
    return response.data;
  },

  // Verify OTP for MFA
  verifyOTP: async (otpData) => {
    const response = await api.post('/auth/verify-otp', otpData);
    return response.data;
  },

  // Refresh access token
  refreshToken: async () => {
    const refreshToken = localStorage.getItem('refreshToken');
    const response = await api.post('/auth/refresh', { refreshToken });
    return response.data;
  },

  // Logout user
  logout: async () => {
    const response = await api.post('/auth/logout');
    return response.data;
  },
};

export const appointmentAPI = {
  // Get all appointments
  getAllAppointments: async () => {
    const response = await api.get('/appointments');
    return response.data;
  },

  // Get appointment by ID
  getAppointmentById: async (id) => {
    const response = await api.get(`/appointments/${id}`);
    return response.data;
  },

  // Create new appointment
  createAppointment: async (appointmentData) => {
    const response = await api.post('/appointments', appointmentData);
    return response.data;
  },

  // Update appointment
  updateAppointment: async (id, appointmentData) => {
    const response = await api.put(`/appointments/${id}`, appointmentData);
    return response.data;
  },

  // Delete appointment
  deleteAppointment: async (id) => {
    const response = await api.delete(`/appointments/${id}`);
    return response.data;
  },

  // Get available time slots
  getAvailableSlots: async (date) => {
    const response = await api.get(`/appointments/available-slots?date=${date}`);
    return response.data;
  },

  // Cancel appointment
  cancelAppointment: async (id) => {
    const response = await api.put(`/appointments/${id}/cancel`);
    return response.data;
  },
};

export const citizenAPI = {
  // Get citizen profile
  getProfile: async () => {
    const response = await api.get('/citizen/profile');
    return response.data;
  },

  // Update citizen profile
  updateProfile: async (profileData) => {
    const response = await api.put('/citizen/profile', profileData);
    return response.data;
  },

  // Get citizen documents
  getDocuments: async () => {
    const response = await api.get('/citizen/documents');
    return response.data;
  },

  // Upload document
  uploadDocument: async (formData) => {
    const response = await api.post('/citizen/documents', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
};

export const gnAPI = {
  // Get GN profile
  getProfile: async () => {
    const response = await api.get('/gn/profile');
    return response.data;
  },

  // Update GN status
  updateStatus: async (status) => {
    const response = await api.put('/gn/status', { status });
    return response.data;
  },

  // Get GN appointments
  getAppointments: async (date) => {
    const response = await api.get(`/gn/appointments?date=${date}`);
    return response.data;
  },

  // Update appointment status
  updateAppointmentStatus: async (id, status) => {
    const response = await api.put(`/gn/appointments/${id}/status`, { status });
    return response.data;
  },

  // Get queue
  getQueue: async () => {
    const response = await api.get('/gn/queue');
    return response.data;
  },

  // Call next in queue
  callNext: async () => {
    const response = await api.post('/gn/queue/call-next');
    return response.data;
  },
};

export const documentAPI = {
  // Get all documents for review
  getDocumentsForReview: async () => {
    const response = await api.get('/documents/review');
    return response.data;
  },

  // Approve document
  approveDocument: async (id) => {
    const response = await api.put(`/documents/${id}/approve`);
    return response.data;
  },

  // Reject document
  rejectDocument: async (id, reason) => {
    const response = await api.put(`/documents/${id}/reject`, { reason });
    return response.data;
  },
};

export const qrAPI = {
  // Generate QR code
  generateQR: async (appointmentId) => {
    const response = await api.post('/qr/generate', { appointmentId });
    return response.data;
  },

  // Scan QR code
  scanQR: async (qrData) => {
    const response = await api.post('/qr/scan', { qrData });
    return response.data;
  },
};

export const queueAPI = {
  // Get queue status
  getQueueStatus: async () => {
    const response = await api.get('/queue/status');
    return response.data;
  },

  // Join queue
  joinQueue: async () => {
    const response = await api.post('/queue/join');
    return response.data;
  },

  // Leave queue
  leaveQueue: async () => {
    const response = await api.post('/queue/leave');
    return response.data;
  },
};

export const broadcastAPI = {
  // Get broadcasts
  getBroadcasts: async () => {
    const response = await api.get('/broadcasts');
    return response.data;
  },

  // Send broadcast
  sendBroadcast: async (broadcastData) => {
    const response = await api.post('/broadcasts', broadcastData);
    return response.data;
  },

  // Mark broadcast as read
  markAsRead: async (id) => {
    const response = await api.put(`/broadcasts/${id}/read`);
    return response.data;
  },
};

export default api;
