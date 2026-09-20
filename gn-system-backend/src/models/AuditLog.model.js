const mongoose = require("mongoose");

// System-wide audit trail. One document per meaningful state-changing
// action, written best-effort (a logging failure must never block the
// underlying request) via utils/auditLog.js. This is what the Admin
// portal's "Audit Logs" tab reads from.
const auditLogSchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    actorEmail: { type: String },
    actorRole: { type: String, enum: ["citizen", "gn", "admin", "system"] },
    action: { type: String, required: true }, // e.g. "appointment.approved"
    targetType: { type: String }, // "Appointment" | "Document" | "User" | "GN" ...
    targetId: { type: mongoose.Schema.Types.ObjectId },
    description: { type: String, required: true },
    metadata: { type: mongoose.Schema.Types.Mixed },
    ip: { type: String },
  },
  { timestamps: true }
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });
auditLogSchema.index({ actor: 1, createdAt: -1 });

module.exports = mongoose.model("AuditLog", auditLogSchema);
