const mongoose = require("mongoose");

const meetingRequestSchema = new mongoose.Schema({
  citizenId: { type: mongoose.Schema.Types.ObjectId, ref: "Citizen", required: true, index: true },
  gnId: { type: mongoose.Schema.Types.ObjectId, ref: "GN", required: true, index: true },
  gnDivisionId: { type: mongoose.Schema.Types.ObjectId, ref: "GNDivision", required: true },
  reason: { type: String, required: true, trim: true, maxlength: 500 },
  status: { type: String, enum: ["pending", "accepted", "declined", "booked"], default: "pending" },
  officerNote: { type: String, trim: true, maxlength: 500 },
  respondedAt: Date,
  appointmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Appointment" },
}, { timestamps: true });

module.exports = mongoose.model("MeetingRequest", meetingRequestSchema);
