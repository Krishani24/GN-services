// ─── utils/inAppNotification.js ──────────────────────────────────────────
const InAppNotification = require("../models/InAppNotification.model");

/**
 * Create an in-app notification. Best-effort: a failure here must never
 * block or fail the request that triggered it, so this never throws.
 */
async function notifyInApp({ recipientId, message, type, link }) {
  try {
    if (!recipientId || !message || !type) return;
    await InAppNotification.create({ recipientId, message, type, link });
  } catch (err) {
    console.error("[inAppNotification] Failed to create notification:", err.message);
  }
}

module.exports = { notifyInApp };
