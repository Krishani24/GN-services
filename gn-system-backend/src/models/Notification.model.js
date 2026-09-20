const mongoose = require("mongoose");

// Logs every notification attempt (currently email only). This is what
// powers the "did the citizen actually get emailed?" question that a plain
// try/catch inside a controller can never answer after the fact — every
// send, success or failure, is recorded here so it's auditable from the
// admin panel instead of only living in server console logs.
const notificationSchema = new mongoose.Schema(
  {
    recipientUser: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    recipientEmail: { type: String, required: true },
    channel: { type: String, enum: ["email"], default: "email" },
    type: {
      type: String,
      required: true,
      enum: [
        "registration_otp",
        "registration_welcome",
        "officer_account_created",
        "appointment_booked",
        "appointment_approved",
        "appointment_rejected",
        "appointment_cancelled",
        "appointment_rescheduled",
        "appointment_signed",
        "document_approved",
        "document_rejected",
        "account_status_changed",
      ],
    },
    subject: { type: String, required: true },
    message: { type: String, required: true },
    relatedType: { type: String }, // "Appointment" | "Document" | "User" | ...
    relatedId: { type: mongoose.Schema.Types.ObjectId },
    status: { type: String, enum: ["sent", "failed"], default: "sent" },
    error: { type: String },
  },
  { timestamps: true }
);

notificationSchema.index({ recipientUser: 1, createdAt: -1 });

module.exports = mongoose.model("Notification", notificationSchema);
