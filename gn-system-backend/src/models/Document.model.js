const mongoose = require("mongoose");

const documentSchema = new mongoose.Schema(
  {
    appointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Appointment",
    },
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
    documentType: { type: String, required: true },
    // Feature 2: AI document validation
    uploadedFiles: [
      {
        fieldName: { type: String }, // e.g. "birth_certificate_copy"
        fileUrl: { type: String },
        fileName: { type: String },
        mimeType: { type: String },
        aiValidation: {
          isValid: { type: Boolean },
          confidence: { type: Number },
          issues: [String],
          checkedAt: { type: Date },
        },
      },
    ],
    // Dynamic checklist result
    checklist: [
      {
        item: String,
        required: Boolean,
        submitted: { type: Boolean, default: false },
      },
    ],
    status: {
      type: String,
      enum: ["draft", "submitted", "under_review", "approved", "rejected"],
      default: "draft",
    },
    rejectionReason: { type: String },
    approvedAt: { type: Date },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Document", documentSchema);
