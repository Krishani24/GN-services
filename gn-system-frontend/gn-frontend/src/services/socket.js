// ── src/services/socket.js ───────────────────────────────────────────────────
// Singleton Socket.io client used for real-time notifications (new
// appointments, status updates, queue position, broadcasts, QR scans).
import { io } from 'socket.io-client';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';
const SOCKET_URL = API_URL.replace(/\/api\/?$/, '');

let socket = null;

export const connectSocket = (userId, role) => {
  if (!userId || !role) return null;

  if (!socket) {
    socket = io(SOCKET_URL, { autoConnect: true, transports: ['websocket', 'polling'] });
  }

  const register = () => socket.emit('register', { userId, role });

  if (socket.connected) {
    register();
  } else {
    socket.off('connect', register);
    socket.on('connect', register);
    if (!socket.active) socket.connect();
  }

  return socket;
};

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};

export const getSocket = () => socket;
