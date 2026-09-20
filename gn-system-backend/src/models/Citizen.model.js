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
    phone: { type: String },
    address: { type: String },
    divisionId: { type: String, required: true }, // linked to GN division
    gnId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "GN",
      required: true,
    },
    notificationPreferences: {
      email: { type: Boolean, default: true },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Citizen", citizenSchema);
