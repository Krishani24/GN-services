const GN = require("../models/GN.model");
const Citizen = require("../models/Citizen.model");

const connectedUsers = new Map(); // userId -> socketId

const initSocket = (io) => {
  io.on("connection", (socket) => {
    console.log(`Socket connected: ${socket.id}`);

    // Register user to socket
    socket.on("register", async ({ userId, role }) => {
      try {
        connectedUsers.set(userId, socket.id);
        socket.userId = userId;
        socket.role = role;

        if (role === "gn") {
          // Controllers emit to `gn_${gn._id}` (the GN profile id), which is
          // different from the User id, so join both to be safe.
          socket.join(`gn_${userId}`);
          const gnProfile = await GN.findOne({ userId }).select("_id divisionId");
          if (gnProfile) {
            socket.join(`gn_${gnProfile._id}`);
            socket.join(`division_${gnProfile.divisionId}`);
          }
        } else if (role === "citizen") {
          // Controllers emit to `citizen_${citizen._id}` (the Citizen profile
          // id), which is different from the User id, so join both.
          socket.join(`citizen_${userId}`);
          const citizenProfile = await Citizen.findOne({ userId }).select("_id divisionId gnId");
          if (citizenProfile) {
            socket.join(`citizen_${citizenProfile._id}`);
            // Resolve the division from the citizen's actual assigned GN
            // officer rather than the citizen's own stored divisionId. That
            // stored value can drift out of sync with the officer's real
            // divisionId (see registerCitizen), so re-deriving it here means
            // broadcasts work correctly even for already-registered accounts.
            let divisionId = citizenProfile.divisionId;
            if (citizenProfile.gnId) {
              const assignedGN = await GN.findById(citizenProfile.gnId).select("divisionId");
              if (assignedGN?.divisionId) divisionId = assignedGN.divisionId;
            }
            if (divisionId) socket.join(`division_${divisionId}`);
          }
        }

        console.log(`${role} registered: ${userId}`);
      } catch (err) {
        console.error("Socket register error:", err.message);
      }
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
