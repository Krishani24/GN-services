const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");
const helmet = require("helmet");
const mongoose = require("mongoose");
const rateLimit = require("express-rate-limit");
const swaggerUi = require("swagger-ui-express");
require("dotenv").config();

const swaggerSpec = require("./config/swagger");
const { connectDB } = require("./config/db");
const { initSocket } = require("./sockets/socketManager");
const User = require("./models/User.model");
const GN = require("./models/GN.model");

// Routes
const authRoutes = require("./routes/auth.routes");
const gnRoutes = require("./routes/gn.routes");
const gnDivisionRoutes = require("./routes/gnDivision.routes");
const citizenRoutes = require("./routes/citizen.routes");
const appointmentRoutes = require("./routes/appointment.routes");
const meetingRequestRoutes = require("./routes/meetingRequest.routes");
const documentRoutes = require("./routes/document.routes");
const queueRoutes = require("./routes/queue.routes");
const broadcastRoutes = require("./routes/broadcast.routes");
const qrRoutes = require("./routes/qr.routes");
const adminRoutes = require("./routes/admin.routes");
const chatbotRoutes = require("./routes/chatbot.routes");
const notificationRoutes = require("./routes/notification.routes");
const serviceRequestRoutes = require("./routes/serviceRequest.routes");
const serviceCatalogRoutes = require("./routes/serviceCatalog.routes");

const app = express();
const httpServer = http.createServer(app);

const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:3000,http://localhost:3001")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin) || origin.startsWith("http://localhost:") || origin.startsWith("http://127.0.0.1:")) {
      callback(null, true);
    } else {
      callback(new Error("Not allowed by CORS"));
    }
  },
  credentials: true,
};

// Socket.io setup
const io = new Server(httpServer, {
  cors: {
    ...corsOptions,
    methods: ["GET", "POST"],
  },
});

// Middleware
app.use(helmet());
app.use(cors(corsOptions));
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === "production" ? 100 : 2000,
  message: "Too many requests from this IP, please try again later.",
});
app.use("/api/", limiter);

// Attach io to req
app.use((req, res, next) => {
  req.io = io;
  next();
});

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/gn", gnRoutes);
app.use("/api/gn-divisions", gnDivisionRoutes);
app.use("/api/citizen", citizenRoutes);
app.use("/api/appointments", appointmentRoutes);
app.use("/api/meeting-requests", meetingRequestRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/queue", queueRoutes);
app.use("/api/broadcast", broadcastRoutes);
app.use("/api/qr", qrRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/chatbot", chatbotRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/requests", serviceRequestRoutes);
app.use("/api/services", serviceCatalogRoutes);

// API documentation (Swagger/OpenAPI)
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.get("/api-docs.json", (req, res) => res.json(swaggerSpec));

// Health check
app.get("/api/health", (req, res) => res.json({ status: "OK" }));

// Global error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || "Internal Server Error",
  });
});

// Init socket handlers
initSocket(io);

const ensureDefaultGN = async () => {
  try {
    const existingGN = await GN.findOne();
    if (existingGN) return;

    let officerUser = await User.findOne({ email: "officer@gov.lk" });
    if (!officerUser) {
      officerUser = await User.create({
        email: "officer@gov.lk",
        password: "Officer123!",
        role: "gn",
        isVerified: true,
      });
    }

    await GN.create({
      userId: officerUser._id,
      name: "Demo Officer",
      gnCode: "COL-001",
      divisionId: "western",
      divisionName: "Colombo 01",
      phone: "0771234567",
      status: "available",
    });

    console.log("Created default GN record for registration flow");
  } catch (err) {
    console.error("Failed to ensure default GN record", err.message);
  }
};

// The project ships an admin account in src/seed.js (admin@gov.lk /
// Admin123!), but nothing ever ran it automatically — there's no npm script
// for it and, unlike the GN officer above, server startup never created one.
// That meant the database genuinely had no admin user, so admin login always
// failed with "Invalid credentials" (technically correct, since no such
// account existed — just very misleading). Mirror ensureDefaultGN so a
// working admin login exists out of the box.
const ensureDefaultAdmin = async () => {
  try {
    const existingAdmin = await User.findOne({ role: "admin" });
    if (existingAdmin) return;

    await User.create({
      email: "admin@gov.lk",
      password: "Admin123!",
      role: "admin",
      isVerified: true,
    });

    console.log("Created default admin account (admin@gov.lk / Admin123!)");
  } catch (err) {
    console.error("Failed to ensure default admin account", err.message);
  }
};

// Start server
const PORT = process.env.PORT || 5000;
connectDB().then(async () => {
  await ensureDefaultGN();
  await ensureDefaultAdmin();
  httpServer.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
});

module.exports = { app, io };
