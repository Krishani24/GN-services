import io from 'socket.io-client';

const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || 'http://localhost:5000';

class SocketService {
  constructor() {
    this.socket = null;
    this.isConnected = false;
  }

  connect() {
    if (this.socket?.connected) return;

    const token = localStorage.getItem('token');
    this.socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    this.socket.on('connect', () => {
      console.log('Connected to socket server');
      this.isConnected = true;
    });

    this.socket.on('disconnect', () => {
      console.log('Disconnected from socket server');
      this.isConnected = false;
    });

    this.socket.on('connect_error', (error) => {
      console.error('Socket connection error:', error);
      this.isConnected = false;
    });
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.isConnected = false;
    }
  }

  // GN Status Updates
  onGNStatusUpdate(callback) {
    if (this.socket) {
      this.socket.on('gn-status-update', callback);
    }
  }

  offGNStatusUpdate(callback) {
    if (this.socket) {
      this.socket.off('gn-status-update', callback);
    }
  }

  // Queue Updates
  onQueueUpdate(callback) {
    if (this.socket) {
      this.socket.on('queue-update', callback);
    }
  }

  offQueueUpdate(callback) {
    if (this.socket) {
      this.socket.off('queue-update', callback);
    }
  }

  // Appointment Updates
  onAppointmentUpdate(callback) {
    if (this.socket) {
      this.socket.on('appointment-update', callback);
    }
  }

  offAppointmentUpdate(callback) {
    if (this.socket) {
      this.socket.off('appointment-update', callback);
    }
  }

  // Document Status Updates
  onDocumentUpdate(callback) {
    if (this.socket) {
      this.socket.on('document-update', callback);
    }
  }

  offDocumentUpdate(callback) {
    if (this.socket) {
      this.socket.off('document-update', callback);
    }
  }

  // Broadcast Messages
  onBroadcast(callback) {
    if (this.socket) {
      this.socket.on('broadcast', callback);
    }
  }

  offBroadcast(callback) {
    if (this.socket) {
      this.socket.off('broadcast', callback);
    }
  }

  // Send messages to server
  emit(event, data) {
    if (this.socket && this.isConnected) {
      this.socket.emit(event, data);
    }
  }

  // Join room
  joinRoom(room) {
    this.emit('join-room', room);
  }

  // Leave room
  leaveRoom(room) {
    this.emit('leave-room', room);
  }
}

const socketService = new SocketService();
export default socketService;
