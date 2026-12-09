// ── src/services/api.js ──────────────────────────────────────────────────────
import axios from 'axios';

const BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

const api = axios.create({ baseURL: BASE_URL, timeout: 15000 });
let refreshPromise = null;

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
    if (err.response?.status === 401 && original && !original._retry && !original.url?.includes('/auth/refresh')) {
      original._retry = true;
      try {
        const currentToken = localStorage.getItem('accessToken');
        const failedToken = original.headers?.Authorization?.replace(/^Bearer /, '');
        if (currentToken && currentToken !== failedToken) {
          original.headers.Authorization = `Bearer ${currentToken}`;
          return api(original);
        }
        if (!refreshPromise) {
          const refresh = localStorage.getItem('refreshToken');
          refreshPromise = axios.post(`${BASE_URL}/auth/refresh`, { refreshToken: refresh })
            .then(({ data }) => {
              localStorage.setItem('accessToken', data.accessToken);
              localStorage.setItem('refreshToken', data.refreshToken);
              return data.accessToken;
            })
            .finally(() => { refreshPromise = null; });
        }
        const accessToken = await refreshPromise;
        original.headers.Authorization = `Bearer ${accessToken}`;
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
  resendOtp:       (email)           => api.post('/auth/resend-otp', { email }),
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
  deleteDocument:   (id)      => api.delete(`/documents/${id}`),
  reviewDocument:   (id, payload) => api.patch(`/documents/${id}/review`, payload),
    verifyApplicantNic:(id) => api.patch(`/documents/${id}/verify-nic`, { confirmed: true }),
  resubmitFile: (documentId, fileId, formData) => api.post(
    `/documents/${documentId}/files/${fileId}/resubmit`, formData,
    { headers: { 'Content-Type': 'multipart/form-data' } },
  ),
  downloadFile: async (documentId, fileId, fallbackName = 'document') => {
    const res = await api.get(`/documents/${documentId}/files/${fileId}/download`, { responseType: 'blob' });
    triggerBlobDownload(res, fallbackName);
  },
  previewFile: async (documentId, fileId) => {
    const previewWindow = window.open('about:blank', '_blank');
    if (previewWindow) previewWindow.opener = null;
    try {
      const res = await api.get(`/documents/${documentId}/files/${fileId}/download`, {
        params: { disposition: 'inline' },
        responseType: 'blob',
      });
      const previewUrl = window.URL.createObjectURL(res.data);
      if (previewWindow) previewWindow.location.href = previewUrl;
      else triggerBlobDownload(res, 'document');
      window.setTimeout(() => window.URL.revokeObjectURL(previewUrl), 60000);
    } catch (error) {
      previewWindow?.close();
      throw error;
    }
  },
  downloadCertificate: async (documentId, fallbackName = 'certificate.pdf') => {
    const res = await api.get(`/documents/${documentId}/certificate`, { responseType: 'blob' });
    triggerBlobDownload(res, fallbackName);
  },
};

export const serviceCatalogAPI = {
  list: () => api.get('/services'),
  get: (key) => api.get(`/services/${encodeURIComponent(key)}`),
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

export const meetingAPI = {
  create: (reason) => api.post('/meeting-requests', { reason }),
  mine: () => api.get('/meeting-requests/mine'),
  officer: () => api.get('/meeting-requests/officer'),
  respond: (id, decision, note) => api.patch(`/meeting-requests/${id}/respond`, { decision, note }),
  slots: (id, date) => api.get(`/meeting-requests/${id}/slots`, { params: { date } }),
  book: (id, date, timeSlot) => api.post(`/meeting-requests/${id}/book`, { date, timeSlot }),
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
  search: (params) => api.get('/gn-divisions', { params }),
  getMapPoints: () => api.get('/gn-divisions/map'),
  getById: (id) => api.get(`/gn/${id}`),
  getDashboard: () => api.get('/gn/dashboard'),
  getProfile: () => api.get('/gn/profile'),
  updateProfile: (payload) => api.patch('/gn/profile', payload),
  toggleStatus: (status) => api.patch('/gn/status', { status }),
  getWorkload: () => api.get('/gn/workload'),
  getDutySchedule: () => api.get('/gn/duty-schedule'),
  updateDutySchedule: (dutySchedule) => api.patch('/gn/duty-schedule', { dutySchedule }),
  getCitizens: () => api.get('/gn/citizens'),
  getResidents: () => api.get('/gn/residents'),
  addResident: (payload) => api.post('/gn/residents', payload),
};

export const adminAPI = {
  getOverview: () => api.get('/admin/overview'),
  getCitizens: () => api.get('/admin/citizens'),
  getOfficers: () => api.get('/admin/officers'),
  getDivisionAssignments: (params) => api.get('/admin/division-assignments', { params }),
  getDistrictOverview: (district, options = {}) => api.get('/admin/district-overview', { params: { ...(district && district !== 'All Districts' ? { district } : {}), ...(options.summaryOnly ? { summaryOnly: 'true' } : {}) } }),
  getDivisions: () => api.get('/admin/divisions'),
  getServices: () => api.get('/admin/services'),
  getReports: () => api.get('/admin/reports'),
  getAnalytics: () => api.get('/admin/analytics'),
  getReportsSummary: () => api.get('/admin/reports/summary'),
  getAuditLogs: (params) => api.get('/admin/audit-logs', { params }),
  createOfficer: (payload) => api.post('/admin/officers', payload),
  assignDivisionOfficer: (divisionId, officerId) => api.patch(`/admin/divisions/${divisionId}/officer`, { officerId }),
  updateCitizenStatus: (id, isActive) => api.patch(`/admin/citizens/${id}/status`, { isActive }),
  updateOfficerStatus: (id, isActive) => api.patch(`/admin/officers/${id}/status`, { isActive }),
  deleteOfficer: (id) => api.delete(`/admin/officers/${id}`),
};

// ── Service Requests ───────────────────────────────────────────────────────────
export const requestAPI = {
  create:       (payload)       => api.post('/requests', payload),
  getMine:      ()               => api.get('/requests/mine'),
  getQueue:     (params)         => api.get('/requests', { params }),
  updateStatus: (id, payload)    => api.patch(`/requests/${id}/status`, payload),
};

// ── Notifications ─────────────────────────────────────────────────────────────
export const notificationAPI = {
  getMine:  ()     => api.get('/notifications/my'),
  markRead: (id)   => api.patch(`/notifications/${id}/read`),
};

// ── Chatbot ───────────────────────────────────────────────────────────────────
export const chatbotAPI = {
  sendMessage: (message, history) => api.post('/chatbot/message', { message, history }),
};

export default api;
