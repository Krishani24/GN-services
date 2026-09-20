const Document = require("../models/Document.model");
const Citizen = require("../models/Citizen.model");
const GN = require("../models/GN.model");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const PDFDocument = require("pdfkit");
const { validateDocumentWithAI } = require("../services/aiValidation.service");
const { getDocumentChecklist } = require("../utils/documentChecklist");
const { sendNotificationEmail } = require("../utils/email");
const { logAudit } = require("../utils/auditLog");

// Resolve a document + confirm the requesting user (citizen, gn, or admin)
// is actually allowed to access its files. Returns { document, citizen, gn }.
const authorizeDocumentAccess = async (req, documentId) => {
  const document = await Document.findById(documentId);
  if (!document) return { error: { status: 404, message: "Document not found" } };

  if (req.user.role === "admin") return { document };

  if (req.user.role === "citizen") {
    const citizen = await Citizen.findOne({ userId: req.user._id });
    if (!citizen || String(document.citizenId) !== String(citizen._id)) {
      return { error: { status: 403, message: "Not authorized to access this document" } };
    }
    return { document, citizen };
  }

  if (req.user.role === "gn") {
    const gn = await GN.findOne({ userId: req.user._id });
    if (!gn || String(document.gnId) !== String(gn._id)) {
      return { error: { status: 403, message: "Not authorized to access this document" } };
    }
    return { document, gn };
  }

  return { error: { status: 403, message: "Not authorized to access this document" } };
};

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

    res.json({ success: true, data: checklist.items.map((i) => i.label), title: checklist.title });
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

      // Update document record: attach the file and mark the matching
      // checklist item as submitted so citizens can track completion.
      const document = await Document.findById(documentId);
      if (!document) {
        return res.status(404).json({ success: false, message: "Document not found" });
      }
      document.uploadedFiles.push(fileEntry);
      const checklistItem = document.checklist.find((c) => c.item === fieldName);
      if (checklistItem) checklistItem.submitted = true;
      await document.save();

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
    if (!citizen) {
      return res.status(404).json({ success: false, message: "Citizen profile not found" });
    }

    const checklistTemplate = getDocumentChecklist(documentType);
    if (!checklistTemplate) {
      return res.status(400).json({ success: false, message: "Unknown document type" });
    }

    const checklist = checklistTemplate.items.map((item) => ({
      item: item.label,
      required: item.required,
      submitted: false,
    }));

    const document = await Document.create({
      citizenId: citizen._id,
      gnId: gnId || citizen.gnId,
      appointmentId: appointmentId || undefined,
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
    if (!citizen) {
      return res.status(404).json({ success: false, message: "Citizen profile not found" });
    }
    const documents = await Document.find({ citizenId: citizen._id }).sort(
      "-createdAt"
    );
    res.json({ success: true, data: documents });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GN: Get documents submitted to this officer for review
exports.getGNDocuments = async (req, res) => {
  try {
    const gn = await GN.findOne({ userId: req.user._id });
    if (!gn) {
      return res.status(404).json({ success: false, message: "GN profile not found" });
    }
    const documents = await Document.find({ gnId: gn._id })
      .populate("citizenId", "fullName nic")
      .sort("-createdAt");
    res.json({ success: true, data: documents });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Citizen: Submit a draft document application for officer review
exports.submitDocument = async (req, res) => {
  try {
    const { documentId } = req.params;
    const citizen = await Citizen.findOne({ userId: req.user._id });
    if (!citizen) {
      return res.status(404).json({ success: false, message: "Citizen profile not found" });
    }

    const document = await Document.findOne({ _id: documentId, citizenId: citizen._id });
    if (!document) {
      return res.status(404).json({ success: false, message: "Document not found" });
    }
    if (document.status !== "draft") {
      return res.status(400).json({ success: false, message: "Only draft applications can be submitted" });
    }

    const missingRequired = document.checklist.some((c) => c.required && !c.submitted);
    if (missingRequired) {
      return res.status(400).json({
        success: false,
        message: "Please upload all required documents before submitting",
      });
    }

    document.status = "submitted";
    await document.save();

    req.io.to(`gn_${document.gnId}`).emit("document:submitted", {
      documentId: document._id,
      citizenName: citizen.fullName,
      documentType: document.documentType,
    });

    res.json({ success: true, data: document });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GN: Review document
exports.reviewDocument = async (req, res) => {
  try {
    const { documentId } = req.params;
    const { status, rejectionReason } = req.body;

    if (!["approved", "rejected"].includes(status)) {
      return res.status(400).json({ success: false, message: "Status must be 'approved' or 'rejected'" });
    }
    if (status === "rejected" && !rejectionReason) {
      return res.status(400).json({ success: false, message: "A rejection reason is required" });
    }

    const update = { status };
    if (status === "approved") update.approvedAt = new Date();
    if (status === "rejected") update.rejectionReason = rejectionReason;

    const document = await Document.findByIdAndUpdate(documentId, update, {
      new: true,
    }).populate("citizenId", "fullName userId");

    if (!document) {
      return res.status(404).json({ success: false, message: "Document not found" });
    }

    // Notify citizen via socket
    req.io
      .to(`citizen_${document.citizenId._id}`)
      .emit("document:status_updated", {
        documentId,
        status,
        rejectionReason,
      });

    const citizen = await Citizen.findById(document.citizenId._id).populate("userId", "email");
    if (citizen?.userId?.email && citizen.notificationPreferences?.email !== false) {
      sendNotificationEmail({
        toEmail: citizen.userId.email,
        toName: citizen.fullName,
        subject: `Document ${status === "approved" ? "Approved" : "Rejected"} — GN Smart Services`,
        message:
          status === "approved"
            ? `Good news — your ${(document.documentType || "").replace(/_/g, " ")} document has been approved. A certificate will be issued.`
            : `Your ${(document.documentType || "").replace(/_/g, " ")} document was rejected.\n\nReason: ${rejectionReason}\n\nPlease correct the issue and resubmit.`,
        type: status === "approved" ? "document_approved" : "document_rejected",
        recipientUser: citizen.userId._id,
        relatedType: "Document",
        relatedId: document._id,
      });
    }

    logAudit(req, {
      action: `document.${status}`,
      targetType: "Document",
      targetId: document._id,
      description: `Document ${status} for ${document.citizenId.fullName}${rejectionReason ? `: ${rejectionReason}` : ""}`,
      metadata: { status, rejectionReason },
    });

    res.json({ success: true, data: document });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Download a single uploaded supporting file (citizen who owns it, the
// reviewing GN officer, or an admin only).
exports.downloadFile = async (req, res) => {
  try {
    const { documentId, fileId } = req.params;
    const { document, error } = await authorizeDocumentAccess(req, documentId);
    if (error) return res.status(error.status).json({ success: false, message: error.message });

    const file = document.uploadedFiles.id
      ? document.uploadedFiles.id(fileId)
      : document.uploadedFiles.find((f) => String(f._id) === fileId);
    if (!file) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    const absolutePath = path.resolve(file.fileUrl);
    if (!fs.existsSync(absolutePath)) {
      return res.status(404).json({ success: false, message: "File is no longer available on the server" });
    }

    res.download(absolutePath, file.fileName || path.basename(absolutePath));
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Citizen: Download the issued certificate/document once the application
// has been approved. Generates (and caches) a signed PDF summarizing the
// approved application on first request.
exports.downloadCertificate = async (req, res) => {
  try {
    const { documentId } = req.params;
    const { document, error } = await authorizeDocumentAccess(req, documentId);
    if (error) return res.status(error.status).json({ success: false, message: error.message });

    if (document.status !== "approved") {
      return res.status(400).json({
        success: false,
        message: "Certificate is only available once the application has been approved",
      });
    }

    const citizen = await Citizen.findById(document.citizenId);
    const gn = await GN.findById(document.gnId);

    // Generate certificate metadata (certificate number + signature hash) once.
    if (!document.certificate?.certificateNumber) {
      const certificateNumber = `GN-${(gn?.gnCode || "CERT").replace(/[^A-Z0-9]/gi, "")}-${document._id
        .toString()
        .slice(-6)
        .toUpperCase()}`;
      const signaturePayload = `${document._id}|${document.documentType}|${citizen?.nic}|${document.approvedAt}`;
      const signatureHash = crypto.createHash("sha256").update(signaturePayload).digest("hex");

      document.certificate = {
        certificateNumber,
        issuedAt: new Date(),
        signatureHash,
      };
      await document.save();
    }

    const checklistTemplate = getDocumentChecklist(document.documentType);
    const title = checklistTemplate?.title || document.documentType.replace(/_/g, " ");

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${document.certificate.certificateNumber}.pdf"`
    );

    const doc = new PDFDocument({ size: "A4", margin: 60 });
    doc.pipe(res);

    doc.fontSize(18).font("Helvetica-Bold").text("Grama Niladhari Service", { align: "center" });
    doc.moveDown(0.3);
    doc.fontSize(14).font("Helvetica").text(title, { align: "center" });
    doc.moveDown(1.5);

    doc.fontSize(11).font("Helvetica-Bold").text("Certificate Number: ", { continued: true }).font("Helvetica").text(document.certificate.certificateNumber);
    doc.font("Helvetica-Bold").text("Issued Date: ", { continued: true }).font("Helvetica").text(new Date(document.approvedAt).toLocaleDateString("en-GB"));
    doc.moveDown(1);

    doc.font("Helvetica-Bold").text("Citizen Name: ", { continued: true }).font("Helvetica").text(citizen?.fullName || "N/A");
    doc.font("Helvetica-Bold").text("NIC Number: ", { continued: true }).font("Helvetica").text(citizen?.nic || "N/A");
    doc.font("Helvetica-Bold").text("Address: ", { continued: true }).font("Helvetica").text(citizen?.address || "N/A");
    doc.moveDown(1);

    doc.font("Helvetica-Bold").text("Issuing GN Division: ", { continued: true }).font("Helvetica").text(gn ? `${gn.divisionName} (${gn.gnCode})` : "N/A");
    doc.font("Helvetica-Bold").text("Issuing Officer: ", { continued: true }).font("Helvetica").text(gn?.name || "N/A");
    doc.moveDown(1.5);

    doc.fontSize(10).font("Helvetica-Oblique").text(
      "This certificate confirms that the above-named citizen's application was reviewed and approved through the GN Smart Appointment & Document Management System.",
      { align: "left" }
    );
    doc.moveDown(1.5);

    doc.fontSize(9).font("Helvetica-Bold").text("Digital Signature (SHA-256): ");
    doc.font("Courier").fontSize(8).text(document.certificate.signatureHash, { width: 470 });
    doc.moveDown(0.5);
    doc.fontSize(8).font("Helvetica").fillColor("#666666").text(
      "Verify this certificate's authenticity by confirming this signature hash matches the record held in the GN system's database."
    );

    doc.end();
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
