const Document = require("../models/Document.model");
const Citizen = require("../models/Citizen.model");
const multer = require("multer");
const path = require("path");
const { validateDocumentWithAI } = require("../services/aiValidation.service");
const { getDocumentChecklist } = require("../utils/documentChecklist");

// Multer config
const storage = multer.diskStorage({
  destination: "uploads/documents/",
  filename: (req, file, cb) => {
    const uniqueName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(
      file.originalname
    )}`;
    cb(null, uniqueName);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "application/pdf"];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error("Only JPEG, PNG, and PDF files are allowed"));
  },
});

// Feature 2: Get dynamic checklist for a document type
exports.getChecklist = async (req, res) => {
  try {
    const { documentType } = req.params;
    const checklist = getDocumentChecklist(documentType);

    if (!checklist) {
      return res
        .status(404)
        .json({ success: false, message: "Unknown document type" });
    }

    res.json({ success: true, data: checklist });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Feature 2: Upload document file with AI validation
exports.uploadAndValidate = [
  upload.single("documentFile"),
  async (req, res) => {
    try {
      if (!req.file) {
        return res
          .status(400)
          .json({ success: false, message: "No file uploaded" });
      }

      const { documentId, fieldName } = req.body;
      const filePath = req.file.path;

      // AI Validation
      const validationResult = await validateDocumentWithAI(
        filePath,
        req.file.mimetype,
        fieldName
      );

      const fileEntry = {
        fieldName,
        fileUrl: filePath,
        fileName: req.file.originalname,
        mimeType: req.file.mimetype,
        aiValidation: {
          isValid: validationResult.isValid,
          confidence: validationResult.confidence,
          issues: validationResult.issues,
          checkedAt: new Date(),
        },
      };

      // Update document record
      const document = await Document.findByIdAndUpdate(
        documentId,
        { $push: { uploadedFiles: fileEntry } },
        { new: true }
      );

      res.json({
        success: true,
        data: {
          file: fileEntry,
          validationResult,
        },
      });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  },
];

// Create a new document request
exports.createDocument = async (req, res) => {
  try {
    const { documentType, appointmentId, gnId } = req.body;
    const citizen = await Citizen.findOne({ userId: req.user._id });

    const checklist = getDocumentChecklist(documentType).map((item) => ({
      item: item.label,
      required: item.required,
      submitted: false,
    }));

    const document = await Document.create({
      citizenId: citizen._id,
      gnId,
      appointmentId,
      documentType,
      checklist,
    });

    res.status(201).json({ success: true, data: document });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Get documents for citizen
exports.getCitizenDocuments = async (req, res) => {
  try {
    const citizen = await Citizen.findOne({ userId: req.user._id });
    const documents = await Document.find({ citizenId: citizen._id }).sort(
      "-createdAt"
    );
    res.json({ success: true, data: documents });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GN: Review document
exports.reviewDocument = async (req, res) => {
  try {
    const { documentId } = req.params;
    const { status, rejectionReason } = req.body;

    const update = { status };
    if (status === "approved") update.approvedAt = new Date();
    if (status === "rejected") update.rejectionReason = rejectionReason;

    const document = await Document.findByIdAndUpdate(documentId, update, {
      new: true,
    });

    // Notify citizen via socket
    req.io
      .to(`citizen_${document.citizenId}`)
      .emit("document:status_updated", {
        documentId,
        status,
        rejectionReason,
      });

    res.json({ success: true, data: document });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
