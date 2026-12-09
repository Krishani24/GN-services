const mongoose = require("mongoose");

const appointmentSchema = new mongoose.Schema(
  {
    citizenId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Citizen",
      required: true,
    },
    documentId: { type: mongoose.Schema.Types.ObjectId, ref: "Document" },
    meetingRequestId: { type: mongoose.Schema.Types.ObjectId, ref: "MeetingRequest" },
    gnId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "GN",
      required: true,
    },
    documentType: {
      type: String,
      required: true,
    },
    appointmentDate: { type: Date, required: true },
    timeSlot: { type: String, required: true }, // e.g. "09:00 - 09:30"
    status: {
      type: String,
      enum: ["pending", "confirmed", "in_progress", "completed", "cancelled"],
      default: "pending",
    },
    // Backs the unique partial index below. true while the booking still
    // holds its slot (pending/confirmed/in_progress); the controller flips
    // it to false on cancel/reject/complete so the slot frees up for reuse.
    // A plain boolean (rather than an $in on status) keeps the partial
    // filter expression portable across MongoDB versions.
    slotActive: { type: Boolean, default: true },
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
// Prevents double-booking at the database level: only one active booking per
// officer/date/slot can exist at a time. Scoped to slotActive so a
// cancelled/completed booking frees the slot for a new one.
appointmentSchema.index(
  { gnId: 1, appointmentDate: 1, timeSlot: 1 },
  { unique: true, partialFilterExpression: { slotActive: true } }
);
appointmentSchema.index({ meetingRequestId: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model("Appointment", appointmentSchema);
