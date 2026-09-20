const mongoose = require("mongoose");

const appointmentSchema = new mongoose.Schema(
  {
    citizenId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Citizen",
      required: true,
    },
    gnId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "GN",
      required: true,
    },
    documentType: {
      type: String,
      required: true,
      enum: [
        "birth_certificate",
        "character_certificate",
        "income_certificate",
        "residence_certificate",
        "marriage_certificate",
        "death_certificate",
        "land_certificate",
        "other",
      ],
    },
    appointmentDate: { type: Date, required: true },
    timeSlot: { type: String, required: true }, // e.g. "09:00 - 09:30"
    status: {
      type: String,
      enum: ["pending", "confirmed", "in_progress", "completed", "cancelled"],
      default: "pending",
    },
    // Feature 3: QR Code
    qrCode: { type: String }, // base64 QR image or token
    qrToken: { type: String, unique: true }, // UUID for verification
    qrScannedAt: { type: Date },
    qrScannedBy: { type: mongoose.Schema.Types.ObjectId, ref: "GN" },
    // Feature 4: Digital Signature
    signatureData: { type: String }, // Base64 signed data
    signedAt: { type: Date },
    signedBy: { type: mongoose.Schema.Types.ObjectId, ref: "GN" },
    // Feature 5: Queue (MongoDB-backed, no external service required)
    queuePosition: { type: Number },
    queueEnteredAt: { type: Date },
    inQueue: { type: Boolean, default: false },
    queueServedAt: { type: Date },
    notes: { type: String },
    // Reason given when an officer rejects a pending appointment or either
    // party cancels a confirmed one.
    statusReason: { type: String },
    // Reschedule tracking: who moved it and what it used to be, so both the
    // citizen and the officer have a record of the change rather than the
    // date silently changing underneath them.
    rescheduleHistory: [
      {
        previousDate: Date,
        previousTimeSlot: String,
        newDate: Date,
        newTimeSlot: String,
        rescheduledBy: { type: String, enum: ["citizen", "gn"] },
        reason: String,
        at: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

// Index for fast queue lookups
appointmentSchema.index({ gnId: 1, appointmentDate: 1, status: 1 });
// Index for fast queue ordering (who's in queue for a GN on a date, in join order)
appointmentSchema.index({ gnId: 1, appointmentDate: 1, inQueue: 1, queueEnteredAt: 1 });

module.exports = mongoose.model("Appointment", appointmentSchema);
