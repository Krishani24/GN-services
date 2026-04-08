const GN = require("../models/GN.model");

const connectedUsers = new Map(); // userId -> socketId

const initSocket = (io) => {
  io.on("connection", (socket) => {
    console.log(`Socket connected: ${socket.id}`);

    // Register user to socket
    socket.on("register", ({ userId, role }) => {
      connectedUsers.set(userId, socket.id);
      socket.userId = userId;
      socket.role = role;

      if (role === "gn") {
        socket.join(`gn_${userId}`);
      } else if (role === "citizen") {
        socket.join(`citizen_${userId}`);
      }

      console.log(`${role} registered: ${userId}`);
    });

    // GN status toggle (Feature 1)
    socket.on("gn:toggle_status", async ({ gnId, status }) => {
      try {
        const gn = await GN.findByIdAndUpdate(
          gnId,
          { status, lastStatusChange: new Date() },
          { new: true }
        );

        // Broadcast to all citizens in that GN division
        io.to(`division_${gn.divisionId}`).emit("gn:status_updated", {
          gnId,
          status,
          message:
            status === "away"
              ? "Officer is away on field duty"
              : "Officer is now available",
        });
      } catch (err) {
        socket.emit("error", { message: err.message });
      }
    });

    // Queue position update (Feature 5)
    socket.on("queue:join", ({ gnId, citizenId }) => {
      socket.join(`queue_${gnId}`);
    });

    // GN broadcast message (Feature 6)
    socket.on("broadcast:send", ({ divisionId, message, gnId }) => {
      io.to(`division_${divisionId}`).emit("broadcast:received", {
        message,
        gnId,
        timestamp: new Date(),
      });
    });

    socket.on("disconnect", () => {
      if (socket.userId) {
        connectedUsers.delete(socket.userId);
      }
      console.log(`Socket disconnected: ${socket.id}`);
    });
  });
};

// Utility: emit to specific user
const emitToUser = (io, userId, event, data) => {
  const socketId = connectedUsers.get(userId);
  if (socketId) {
    io.to(socketId).emit(event, data);
  }
};

module.exports = { initSocket, emitToUser, connectedUsers };
