// ── src/services/api.js ──────────────────────────────────────────────────────
import axios from 'axios';

const BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

const api = axios.create({ baseURL: BASE_URL, timeout: 15000 });

// Attach access token to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Auto-refresh on 401
api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const original = err.config;
    if (err.response?.status === 401 && !original._retry) {
      original._retry = true;
      try {
        const refresh = localStorage.getItem('refreshToken');
        const { data } = await axios.post(`${BASE_URL}/auth/refresh`, { refreshToken: refresh });
        localStorage.setItem('accessToken',  data.accessToken);
        localStorage.setItem('refreshToken', data.refreshToken);
        original.headers.Authorization = `Bearer ${data.accessToken}`;
        return api(original);
      } catch {
        localStorage.clear();
        window.location.href = '/login';
      }
    }
    return Promise.reject(err);
  }
);

// ── Auth ─────────────────────────────────────────────────────────────────────
export const authAPI = {
  registerCitizen: (payload) => api.post('/auth/register/citizen', payload),
  login:           (email, password) => api.post('/auth/login', { email, password }),
  verifyOTP:       (tempToken, otp)  => api.post('/auth/verify-otp', { tempToken, otp }),
  refresh:         (refreshToken)    => api.post('/auth/refresh', { refreshToken }),
  logout:          ()                => api.post('/auth/logout'),
  getMe:           ()                => api.get('/auth/me'),
  changePassword:  (payload)         => api.patch('/auth/change-password', payload),
};

// ── Citizen ───────────────────────────────────────────────────────────────────
export const citizenAPI = {
  getProfile:    ()        => api.get('/citizen/profile'),
  updateProfile: (payload) => api.patch('/citizen/profile', payload),
  getMyBroadcasts: ()      => api.get('/broadcast/mine'),
};

// Trigger a browser "Save As" for a blob response, inferring the filename
// from the Content-Disposition header when present.
const triggerBlobDownload = (response, fallbackName) => {
  const disposition = response.headers['content-disposition'] || '';
  const match = disposition.match(/filename="?([^"]+)"?/);
  const filename = match?.[1] || fallbackName;

  const url = window.URL.createObjectURL(new Blob([response.data]));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};

// ── Documents ─────────────────────────────────────────────────────────────────
export const documentAPI = {
  getChecklist:     (type)    => api.get(`/documents/checklist/${type}`),
  getMyDocuments:   ()        => api.get('/documents/mine'),
  getGNDocuments:   ()        => api.get('/documents/gn'),
  createDocument:   (payload) => api.post('/documents', payload),
  uploadAndValidate:(formData)=> api.post('/documents/upload-validate', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  submitDocument:   (id)      => api.patch(`/documents/${id}/submit`),
  reviewDocument:   (id, payload) => api.patch(`/documents/${id}/review`, payload),
  downloadFile: async (documentId, fileId, fallbackName = 'document') => {
    const res = await api.get(`/documents/${documentId}/files/${fileId}/download`, { responseType: 'blob' });
    triggerBlobDownload(res, fallbackName);
  },
  downloadCertificate: async (documentId, fallbackName = 'certificate.pdf') => {
    const res = await api.get(`/documents/${documentId}/certificate`, { responseType: 'blob' });
    triggerBlobDownload(res, fallbackName);
  },
};

// ── Appointments ──────────────────────────────────────────────────────────────
export const appointmentAPI = {
  getSlots:       (params)  => api.get('/appointments/slots', { params }),
  recommendSlot:  (params)  => api.get('/appointments/recommend-slot', { params }), // Feature 4
  book:           (payload) => api.post('/appointments', payload),
  getMyBookings:  ()        => api.get('/appointments/mine'),
  cancel:         (id, reason) => api.delete(`/appointments/${id}`, { data: { reason } }),
  getGNQueue:     (params)  => api.get('/appointments/gn', { params }),
  updateStatus:   (id, payload) => api.patch(`/appointments/${id}/status`, payload),
  reject:         (id, reason)  => api.patch(`/appointments/${id}/reject`, { reason }),
  reschedule:     (id, payload) => api.patch(`/appointments/${id}/reschedule`, payload),
  signAppointment:(payload) => api.post('/appointments/sign', payload),
};

// ── Queue ─────────────────────────────────────────────────────────────────────
export const queueAPI = {
  getStatus:     (gnId, date)     => api.get(`/queue/status/${gnId}/${date}`),
  joinQueue:     (payload)        => api.post('/queue/join', payload),
  getMyPosition: (appointmentId)  => api.get(`/queue/position/${appointmentId}`),
  callNext:      (gnId, date)     => api.post('/queue/next', { gnId, date }),
};

// ── QR ────────────────────────────────────────────────────────────────────────
export const qrAPI = {
  generate: (appointmentId) => api.get(`/qr/generate/${appointmentId}`),
  scan:     (qrToken)       => api.post('/qr/scan', { qrToken }),
};

// ── Broadcasts ────────────────────────────────────────────────────────────────
export const broadcastAPI = {
  send:    (payload) => api.post('/broadcast', payload),
  getAll:  () => api.get('/broadcast/history'),
  getMine: () => api.get('/broadcast/mine'),
};

// ── GN ────────────────────────────────────────────────────────────────────────
export const gnAPI = {
  getAll: (params) => api.get('/gn', { params }),
  getById: (id) => api.get(`/gn/${id}`),
  getDashboard: () => api.get('/gn/dashboard'),
  getProfile: () => api.get('/gn/profile'),
  updateProfile: (payload) => api.patch('/gn/profile', payload),
  toggleStatus: (status) => api.patch('/gn/status', { status }),
  setupMFA: () => api.post('/gn/mfa/setup'),
  enableMFA: (otp) => api.post('/gn/mfa/enable', { otp }),
  getWorkload: () => api.get('/gn/workload'),
  getDutySchedule: () => api.get('/gn/duty-schedule'),
  updateDutySchedule: (dutySchedule) => api.patch('/gn/duty-schedule', { dutySchedule }),
};

export const adminAPI = {
  getOverview: () => api.get('/admin/overview'),
  getCitizens: () => api.get('/admin/citizens'),
  getOfficers: () => api.get('/admin/officers'),
  getDivisions: () => api.get('/admin/divisions'),
  getServices: () => api.get('/admin/services'),
  getReports: () => api.get('/admin/reports'),
  getAnalytics: () => api.get('/admin/analytics'),
  getAuditLogs: (params) => api.get('/admin/audit-logs', { params }),
  createOfficer: (payload) => api.post('/admin/officers', payload),
  updateCitizenStatus: (id, isActive) => api.patch(`/admin/citizens/${id}/status`, { isActive }),
  updateOfficerStatus: (id, isActive) => api.patch(`/admin/officers/${id}/status`, { isActive }),
};

// ── Chatbot ───────────────────────────────────────────────────────────────────
export const chatbotAPI = {
  sendMessage: (message, history) => api.post('/chatbot/message', { message, history }),
};

export default api;
