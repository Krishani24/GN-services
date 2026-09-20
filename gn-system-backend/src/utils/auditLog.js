// ─── utils/auditLog.js ───────────────────────────────────────────────────────
const AuditLog = require("../models/AuditLog.model");

/**
 * Record an audit trail entry. Best-effort: a logging failure must never
 * block or fail the request that triggered it, so this never throws.
 *
 * @param {import('express').Request} req - used to pull the acting user + IP
 * @param {Object} entry
 * @param {string} entry.action - e.g. "appointment.approved"
 * @param {string} [entry.targetType] - e.g. "Appointment"
 * @param {string|import('mongoose').Types.ObjectId} [entry.targetId]
 * @param {string} entry.description - human-readable summary
 * @param {Object} [entry.metadata]
 */
async function logAudit(req, { action, targetType, targetId, description, metadata }) {
  try {
    await AuditLog.create({
      actor: req.user?._id,
      actorEmail: req.user?.email,
      actorRole: req.user?.role || "system",
      action,
      targetType,
      targetId,
      description,
      metadata,
      ip: req.ip,
    });
  } catch (err) {
    console.error("[audit] Failed to record audit log entry:", err.message);
  }
}

module.exports = { logAudit };
