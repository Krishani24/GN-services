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
        slotIndex: { type: Number },
        fileHash: { type: String, select: false },
        encryption: {
          algorithm: { type: String, enum: ["aes-256-gcm"] },
          nonce: { type: String },
          authenticationTag: { type: String },
          keyVersion: { type: String },
          migrationSourcePath: { type: String },
        },
        aiValidation: {
          isValid: { type: Boolean },
          documentTypeMatch: { type: Boolean },
          summary: { type: String },
          duplicateMatch: { type: Boolean },
          duplicateCheckStatus: { type: String, enum: ["checked", "unchecked", "not_applicable"] },
          uncheckedHistoricalUploads: { type: Number },
          confidence: { type: Number },
          issues: [String],
          checkedAt: { type: Date },
        },
        // Advisory-only tampering triage (never used to block/reject a submission)
        authenticityFlag: {
          type: String,
          enum: ["clear", "suspicious", "unchecked"],
          default: "unchecked",
        },
        authenticityReasons: [String],
        // Feature 2 (per-document rejection): set when a GN officer rejects
        // this specific uploaded file; cleared on resubmission.
        rejectionReason: { type: String },
        // Advisory-only OCR document-type + name-match check (never used to
        // block/reject a submission) — see services/ocrVerification.service.js
        documentVerification: {
          expectedType: { type: String, enum: ["nic", "birth_certificate", "other"] },
          detectedType: { type: String },
          typeMatch: { type: Boolean },
          extractedIdNumber: { type: String },
          nameMatch: {
            score: { type: Number },
            flag: { type: String, enum: ["match", "partial", "mismatch"] },
            source: { type: String, enum: ["label", "fallback"] },
          },
          status: {
            type: String,
            enum: ["checked", "unchecked"],
            default: "unchecked",
          },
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
      enum: ["draft", "submitted", "under_review", "approved", "rejected", "withdrawn"],
      default: "draft",
    },
    rejectionReason: { type: String },
    deletedByCitizenAt: { type: Date, default: null },
    approvedAt: { type: Date },
    // Issued certificate metadata (generated once the document is approved)
    certificate: {
      certificateNumber: { type: String },
      issuedAt: { type: Date },
      signatureHash: { type: String }, // SHA-256 hash, kept for backward compatibility
      // PKI digital signature (node-forge, RSA-2048/SHA-256): the canonical
      // signedPayload plus this signature can be verified offline by anyone
      // holding the system's public key — no database lookup required.
      signedPayload: { type: String },
      signature: { type: String },
    },
  },
  { timestamps: true }
);

// getGNDocuments / getCitizenDocuments filter by one of these and sort by
// createdAt — without an index both become full collection scans as the
// number of applications grows.
documentSchema.index({ gnId: 1, createdAt: -1 });
documentSchema.index({ citizenId: 1, createdAt: -1 });

module.exports = mongoose.model("Document", documentSchema);
