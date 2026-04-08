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
    // Feature 5: Queue
    queuePosition: { type: Number },
    queueEnteredAt: { type: Date },
    notes: { type: String },
  },
  { timestamps: true }
);

// Index for fast queue lookups
appointmentSchema.index({ gnId: 1, appointmentDate: 1, status: 1 });

module.exports = mongoose.model("Appointment", appointmentSchema);
