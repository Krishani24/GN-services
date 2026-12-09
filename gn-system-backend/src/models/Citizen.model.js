const mongoose = require("mongoose");

const citizenSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    fullName: { type: String, required: true },
    nic: { type: String, required: true, unique: true },
    nicVerification: {
      verifiedNic: { type: String },
      verifiedAt: { type: Date },
      verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "GN" },
    },
    phone: { type: String },
    address: { type: String },
    // GNDivision is the authoritative, officer-independent division link —
    // required so every citizen can be placed in a real division even when
    // no officer has signed up for it yet. divisionId/divisionName below are
    // legacy string fields other code (socket rooms, broadcasts) still reads;
    // they're derived at registration time, not required to equal an officer's.
    gnDivisionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "GNDivision",
      required: true,
      index: true,
    },
    divisionId: { type: String, required: true }, // room-key string; see auth.controller registerCitizen
    // Optional: the officer handling this citizen, if one has been assigned
    // to their division yet. No longer required — a citizen can register
    // into a division with no officer, and appointment/document booking
    // (which do require a gnId) will surface that absence at booking time.
    gnId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "GN",
    },
    notificationPreferences: {
      email: { type: Boolean, default: true },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Citizen", citizenSchema);
