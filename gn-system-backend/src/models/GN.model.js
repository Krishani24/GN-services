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
    divisionId: { type: String, required: true },
    divisionName: { type: String, required: true },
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
  },
  { timestamps: true }
);

module.exports = mongoose.model("GN", gnSchema);
