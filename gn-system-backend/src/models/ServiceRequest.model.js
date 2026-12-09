const mongoose = require("mongoose");

// Citizen-facing general service request (separate from the appointment /
// document-upload flow). Scoped to the citizen's own gnDivisionId at
// creation time so officer division-scoping (GET /api/requests) is a plain
// equality match against the officer's own GN.gnDivisionId, not a join.
const REQUEST_TYPES = [
  "character_certificate",
  "address_verification",
  "income_certificate",
  "other",
];

const serviceRequestSchema = new mongoose.Schema(
  {
    citizenId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Citizen",
      required: true,
    },
    gnDivisionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "GNDivision",
      required: true,
      index: true,
    },
    requestType: { type: String, required: true, trim: true, enum: REQUEST_TYPES },
    description: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ["submitted", "under_review", "approved", "rejected"],
      default: "submitted",
    },
    assignedOfficerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "GN",
    },
    decisionNote: { type: String },
  },
  { timestamps: true }
);

serviceRequestSchema.index({ gnDivisionId: 1, status: 1 });
serviceRequestSchema.index({ citizenId: 1, createdAt: -1 });

const ServiceRequest = mongoose.model("ServiceRequest", serviceRequestSchema);
ServiceRequest.REQUEST_TYPES = REQUEST_TYPES;
module.exports = ServiceRequest;
