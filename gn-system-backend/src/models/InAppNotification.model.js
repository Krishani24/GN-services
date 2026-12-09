const mongoose = require("mongoose");

// In-app notification feed (bell icon), separate from Notification.model.js
// which is an email-delivery log. These are read/unread items shown inside
// the app itself.
const inAppNotificationSchema = new mongoose.Schema(
  {
    recipientId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    message: { type: String, required: true },
    type: { type: String, required: true },
    read: { type: Boolean, default: false },
    link: { type: String },
  },
  { timestamps: true }
);

inAppNotificationSchema.index({ recipientId: 1, createdAt: -1 });

module.exports = mongoose.model("InAppNotification", inAppNotificationSchema);
