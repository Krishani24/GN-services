const mongoose = require("mongoose");

const broadcastSchema = new mongoose.Schema(
  {
    gnId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "GN",
      required: true,
    },
    divisionId: { type: String, required: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    type: {
      type: String,
      enum: ["general", "health", "emergency", "distribution", "event"],
      default: "general",
    },
    targetAudience: {
      type: String,
      enum: ["all", "specific"],
      default: "all",
    },
    recipientCount: { type: Number, default: 0 },
    readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: "Citizen" }],
    expiresAt: { type: Date },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Broadcast", broadcastSchema);
