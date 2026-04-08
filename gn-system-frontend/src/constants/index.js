// User roles
export const USER_ROLES = {
  CITIZEN: 'citizen',
  GN: 'gn',
  ADMIN: 'admin',
};

// Appointment statuses
export const APPOINTMENT_STATUS = {
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  NO_SHOW: 'no_show',
};

// Document statuses
export const DOCUMENT_STATUS = {
  PENDING: 'pending',
  UNDER_REVIEW: 'under_review',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  EXPIRED: 'expired',
};

// Queue statuses
export const QUEUE_STATUS = {
  WAITING: 'waiting',
  SERVING: 'serving',
  COMPLETED: 'completed',
  SKIPPED: 'skipped',
};

// API base URLs
export const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

// Local storage keys
export const STORAGE_KEYS = {
  TOKEN: 'token',
  REFRESH_TOKEN: 'refreshToken',
  USER: 'user',
  ROLE: 'role',
};

// Document types
export const DOCUMENT_TYPES = {
  BIRTH_CERTIFICATE: 'birth_certificate',
  DEATH_CERTIFICATE: 'death_certificate',
  MARRIAGE_CERTIFICATE: 'marriage_certificate',
  IDENTITY_CARD: 'identity_card',
  PASSPORT: 'passport',
  DRIVING_LICENSE: 'driving_license',
  PROPERTY_DEED: 'property_deed',
  BUSINESS_LICENSE: 'business_license',
  OTHER: 'other',
};

// Time slots for appointments
export const TIME_SLOTS = [
  '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '12:00', '12:30', '13:00', '13:30', '14:00', '14:30',
  '15:00', '15:30', '16:00', '16:30', '17:00'
];

// Broadcast types
export const BROADCAST_TYPES = {
  GENERAL: 'general',
  EMERGENCY: 'emergency',
  APPOINTMENT: 'appointment',
  DOCUMENT: 'document',
  SYSTEM: 'system',
};
