const mongoose = require("mongoose");

const gnSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    name: { type: String, required: true },
    gnCode: { type: String, required: true, unique: true }, // e.g. "WP/COL/001"
    // Legacy values are populated from GNDivision when an admin assigns this
    // officer; they are optional for officers awaiting an assignment.
    divisionId: { type: String },
    divisionName: { type: String },
    // Optional link into the GNDivision reference table. Kept optional (not
    // required) so existing officers created before this field existed, and
    // the legacy divisionId/divisionName above, keep working untouched.
    gnDivisionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "GNDivision",
      index: true,
    },
    phone: { type: String },
    // Feature 1: Availability
    status: {
      type: String,
      enum: ["available", "away", "offline"],
      default: "offline",
    },
    lastStatusChange: { type: Date, default: Date.now },
    // Digital signature public key (Feature 4)
    publicKey: { type: String },
    webAuthnCredentials: [
      {
        credentialId: String,
        publicKey: String,
        counter: Number,
      },
    ],
    // Feature 2: Weekly duty schedule, settable by the officer or an admin.
    dutySchedule: [
      {
        day: {
          type: String,
          enum: [
            "monday",
            "tuesday",
            "wednesday",
            "thursday",
            "friday",
            "saturday",
            "sunday",
          ],
          required: true,
        },
        start: { type: String, required: true }, // "09:00"
        end: { type: String, required: true }, // "17:00"
        type: {
          type: String,
          enum: ["office", "field", "leave", "meeting"],
          default: "office",
        },
      },
    ],
    // Soft removal keeps historical appointments/documents linked to the
    // officer while hiding the account from active officer workflows.
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model("GN", gnSchema);
