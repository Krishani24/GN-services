const Document = require("../models/Document.model");
const Appointment = require("../models/Appointment.model");
const Citizen = require("../models/Citizen.model");
const IdentityFileClaim = require("../models/IdentityFileClaim.model");
const GN = require("../models/GN.model");
const GNDivision = require("../models/GNDivision.model");
const ServiceCatalog = require("../models/ServiceCatalog.model");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const PDFDocument = require("pdfkit");
const QRCode = require("qrcode");
const { validateDocumentWithAI, checkAuthenticity } = require("../services/aiValidation.service");
const { deriveExpectedType, verifyDocumentImage } = require("../services/ocrVerification.service");
const { getDocumentChecklist } = require("../utils/documentChecklist");
const { computeReadiness } = require("../utils/documentReadiness");
const { normalizeNic, hasVerifiedNic, hasForeignNicUpload, getNicVerification, missingReviewDocuments } = require("../utils/applicationReview");
const { withApplicantNic, ensureApplicantNicChecklist, applicantNicLabel, applicantNicIssue } = require("../utils/applicantNic");
const { sendNotificationEmail } = require("../utils/email");
const { logAudit } = require("../utils/auditLog");
const { signCertificateData, verifySignature, getPublicKeyPem } = require("../utils/certSigning");
const { notifyInApp } = require("../utils/inAppNotification");
const {
  createTemporaryPlaintextFile,
  decryptBuffer,
  requireEncryptionConfig,
  resolveStoredPath,
  writeEncryptedFile,
} = require("../services/documentEncryption.service");

const TWO_PHOTO_REQUIREMENT = /^two passport-size photographs$/i;
const IDENTITY_FIELD_PATTERN = /\bnic\b|\bnics\b|national\s+identity|national\s+id|identity\s+card|\bid\s+card\b|passport[-\s]*size\s+photo(?:graph)?s?|passport\s+photo/i;

const isTwoPhotoRequirement = (fieldName) => TWO_PHOTO_REQUIREMENT.test(String(fieldName || "").trim());
const isIdentityRelatedField = (fieldName) => IDENTITY_FIELD_PATTERN.test(String(fieldName || ""));

const hashFile = (filePath) => {
  try {
    return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
  } catch (_err) {
    return null;
  }
};
const hashBuffer = (buffer) => crypto.createHash("sha256").update(buffer).digest("hex");

const getStoredFileHash = (file) => {
  if (file.fileHash) return file.fileHash;
  if (!file.fileUrl) return null;
  try {
    const storedBytes = fs.readFileSync(resolveStoredPath(file.fileUrl));
    const originalBytes = file.encryption?.algorithm
      ? decryptBuffer(storedBytes, file.encryption)
      : storedBytes;
    return hashBuffer(originalBytes);
  } catch (_err) {
    return null;
  }
};

const getFileSlotIndex = (file, index) =>
  Number.isInteger(file.slotIndex) ? file.slotIndex : index;

const hasTwoDistinctPhotos = (uploadedFiles, fieldName) => {
  const photoFiles = (uploadedFiles || []).filter((file) => file.fieldName === fieldName);
  const slots = new Map();
  photoFiles.forEach((file, index) => {
    slots.set(getFileSlotIndex(file, index), getStoredFileHash(file));
  });
  const firstHash = slots.get(0);
  const secondHash = slots.get(1);
  return Boolean(firstHash && secondHash && firstHash !== secondHash);
};

const synchronizePhotoChecklist = (document) => {
  for (const item of document.checklist || []) {
    if (isTwoPhotoRequirement(item.item)) {
      item.submitted = hasTwoDistinctPhotos(document.uploadedFiles, item.item);
    }
  }
};

const serializeDocument = (document) => {
  const data = document?.toObject ? document.toObject() : { ...document };
  data.uploadedFiles = (data.uploadedFiles || []).map((file) => {
    const safeFile = file?.toObject ? file.toObject() : { ...file };
    delete safeFile.fileUrl;
    delete safeFile.fileHash;
    delete safeFile.encryption;
    return safeFile;
  });
  return data;
};

const checkCrossCitizenDuplicate = async (fileHash, citizenId) => {
  if (!fileHash) {
    return { status: "unchecked", matched: false, uncheckedHistoricalUploads: 0 };
  }

  try {
    const records = await Document.find({
      citizenId: { $ne: citizenId },
      "uploadedFiles.fieldName": { $regex: IDENTITY_FIELD_PATTERN },
    }).select("+uploadedFiles.fileHash");

    let matched = false;
    let uncheckedHistoricalUploads = 0;
    for (const record of records) {
      for (const existingFile of record.uploadedFiles || []) {
        if (!isIdentityRelatedField(existingFile.fieldName)) continue;
        const existingHash = getStoredFileHash(existingFile);
        if (!existingHash) {
          uncheckedHistoricalUploads += 1;
        } else if (existingHash === fileHash) {
          matched = true;
        }
      }
    }

    return {
      status: uncheckedHistoricalUploads ? "unchecked" : "checked",
      matched,
      uncheckedHistoricalUploads,
    };
  } catch (_err) {
    return { status: "unchecked", matched: false, uncheckedHistoricalUploads: 1 };
  }
};

const NIC_IMAGE_ALREADY_USED = "This NIC image is already attached to another citizen account. Upload your own NIC, or contact your GN officer if this is your card.";

const reserveNicImage = async (fileHash, citizenId) => {
  if (!fileHash || !citizenId) throw new Error("NIC upload cannot be checked for duplicate use");
  try {
    const claim = await IdentityFileClaim.findOneAndUpdate(
      { _id: fileHash },
      { $setOnInsert: { citizenId } },
      { upsert: true, new: true }
    );
    return String(claim?.citizenId) === String(citizenId);
  } catch (error) {
    // Two first-time uploads can race on _id. Treat the losing request as a
    // conflict unless the winning claim belongs to this same citizen.
    if (error.code !== 11000) throw error;
    const claim = await IdentityFileClaim.findById(fileHash);
    return String(claim?.citizenId) === String(citizenId);
  }
};

const makeValidationResult = ({ aiResult, expectedType, ocrResult, duplicateCheck, fieldName }) => {
  const ocrExpected = expectedType !== "other";
  const ocrMismatch = ocrExpected && ocrResult.status === "checked" && ocrResult.typeMatch === false;
  // A vision guess must not override an OCR result that recognized the NIC.
  // If OCR is unavailable, a vision mismatch is only an advisory for review.
  const typeMismatch = ocrExpected ? ocrMismatch : aiResult.documentTypeMatch === false;
  const typeMatch = ocrExpected
    ? (ocrResult.status === "checked" && ocrResult.typeMatch === true ? true : ocrMismatch ? false : null)
    : (aiResult.documentTypeMatch === true ? true : aiResult.documentTypeMatch === false ? false : null);
  const duplicateUncertain = duplicateCheck.status === "unchecked";
  let isValid = null;

  if (typeMismatch) {
    isValid = false;
  } else if (!duplicateCheck.matched && !duplicateUncertain && typeMatch === true) {
    if (aiResult.isValid === true) isValid = true;
    else if (aiResult.isValid === false) isValid = false;
  }

  let summary;
  if (typeMismatch) {
    summary = `This file does not appear to match “${fieldName}”. Please upload the requested document.`;
  } else if (duplicateCheck.matched) {
    summary = "An exact duplicate-file signal was detected. This upload requires manual GN review.";
  } else if (duplicateUncertain) {
    summary = `The exact-file check could not inspect ${duplicateCheck.uncheckedHistoricalUploads || "some"} historical upload(s); this upload requires manual GN review.`;
  } else if (typeMatch !== true) {
    summary = "The requested document type could not be confirmed automatically. Your upload was saved for GN officer review.";
  } else if (isValid === true) {
    summary = aiResult.summary || "The requested document type and readability checks passed.";
  } else if (typeMatch === true && aiResult.isValid == null) {
    summary = "The requested document type was recognized, but automatic validation could not finish. Your upload was saved for GN officer review.";
  } else {
    summary = aiResult.summary || "Validation was unsuccessful or uncertain. This upload requires manual GN review.";
  }

  const issues = Array.isArray(aiResult.issues) ? [...aiResult.issues] : [];
  if (typeMismatch && !issues.some((issue) => /wrong document type|does not appear to match/i.test(issue))) {
    issues.push(summary);
  } else if (duplicateCheck.matched) {
    issues.push("Exact duplicate-file signal; manual review required.");
  } else if (duplicateUncertain) {
    issues.push("Some historical identity-related uploads could not be checked.");
  } else if (isValid !== true && !issues.length) {
    issues.push(summary);
  }

  return {
    isValid,
    documentTypeMatch: typeMatch,
    requiresManualReview: isValid !== true,
    duplicateMatch: duplicateCheck.matched,
    duplicateCheck: {
      status: duplicateCheck.status,
      uncheckedHistoricalUploads: duplicateCheck.uncheckedHistoricalUploads,
    },
    confidence: aiResult.confidence ?? null,
    issues,
    summary,
    message: summary,
  };
};

const runUploadChecks = async ({ filePath, fileHash: suppliedFileHash, mimeType, fieldName, citizen }) => {
  const expectedType = deriveExpectedType(fieldName);
  let aiResult;
  let authenticityResult;
  let ocrResult;
  try {
    aiResult = await validateDocumentWithAI(filePath, mimeType, fieldName);
  } catch (_err) {
    aiResult = { isValid: null, documentTypeMatch: null, confidence: null, issues: ["AI validation unavailable"] };
  }
  try {
    authenticityResult = await checkAuthenticity(filePath, mimeType, fieldName);
  } catch (_err) {
    authenticityResult = { flag: "unchecked", reasons: [] };
  }
  try {
    ocrResult = await verifyDocumentImage({
      filePath,
      expectedType,
      citizenFullName: citizen?.fullName || null,
      citizenNic: citizen?.nic || null,
    });
  } catch (_err) {
    ocrResult = { status: "unchecked" };
  }
  const fileHash = suppliedFileHash || hashFile(filePath);
  const duplicateCheck = isIdentityRelatedField(fieldName)
    ? await checkCrossCitizenDuplicate(fileHash, citizen?._id)
    : { status: "not_applicable", matched: false, uncheckedHistoricalUploads: 0 };

  const validationResult = makeValidationResult({
    aiResult: aiResult || { isValid: null, documentTypeMatch: null, issues: [] },
    expectedType,
    ocrResult: ocrResult || { status: "unchecked" },
    duplicateCheck,
    fieldName,
  });
  // OCR and exact-file matches are signals for human review, not proof that
  // the applicant uploaded the wrong card. The officer checks the original.
  if (expectedType === "nic" && validationResult.documentTypeMatch === false) {
    validationResult.documentTypeMatch = null;
    validationResult.isValid = null;
    validationResult.requiresManualReview = true;
    validationResult.summary = "The NIC image could not be confirmed automatically. Your upload was saved for GN officer review.";
    validationResult.message = validationResult.summary;
  }
  if (expectedType === "nic" && validationResult.isValid === false) {
    validationResult.isValid = null;
    validationResult.requiresManualReview = true;
    validationResult.summary = "Automatic NIC validation was inconclusive. Your upload was saved for GN officer review.";
    validationResult.message = validationResult.summary;
  }
  if (expectedType === "nic" && ocrResult?.extractedIdNumber && citizen?.nic &&
      normalizeNic(ocrResult.extractedIdNumber) !== normalizeNic(citizen.nic)) {
    validationResult.isValid = null;
    validationResult.requiresManualReview = true;
    validationResult.summary = "NIC uploaded. OCR could not reliably read the number. You can continue; your GN officer will compare the original card with your profile.";
    validationResult.message = validationResult.summary;
    validationResult.issues.push(validationResult.summary);
  }
  if (expectedType === "nic" && ocrResult?.typeMatch === true && ocrResult?.extractedIdNumber && citizen?.nic &&
      normalizeNic(ocrResult.extractedIdNumber) === normalizeNic(citizen.nic)) {
    validationResult.summary = "NIC uploaded. OCR reads the registered number. Your GN officer must compare the original card with your profile before identity is confirmed.";
    validationResult.message = validationResult.summary;
  }
  if (expectedType === "nic" && ocrResult?.nameMatch?.flag === "mismatch" &&
      ocrResult.nameMatch.source === "label") {
    validationResult.isValid = null;
    validationResult.requiresManualReview = true;
    validationResult.summary = "NIC uploaded. OCR could not reliably read the name. You can continue; your GN officer will compare the original card with your profile.";
    validationResult.message = validationResult.summary;
    validationResult.issues.push(validationResult.summary);
  }
  return { aiResult, authenticityResult, expectedType, ocrResult, fileHash, duplicateCheck, validationResult };
};

// Resolve a document + confirm the requesting user (citizen, gn, or admin)
// is actually allowed to access its files. Returns { document, citizen, gn }.
const authorizeDocumentAccess = async (req, documentId) => {
  let documentQuery = Document.findById(documentId);
  if (documentQuery && typeof documentQuery.select === "function") {
    documentQuery = documentQuery.select("+uploadedFiles.fileHash");
  }
  const document = await documentQuery;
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

const upload = multer({
  storage: multer.memoryStorage(),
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
    const catalogService = await ServiceCatalog.findOne({ documentType, active: true }).lean();
    const checklist = catalogService
      ? { title: catalogService.translations?.en?.name || documentType, items: catalogService.checklist || [] }
      : getDocumentChecklist(documentType);

    if (!checklist) {
      return res
        .status(404)
        .json({ success: false, message: "Unknown document type" });
    }

    res.json({ success: true, data: withApplicantNic(checklist.items), title: checklist.title });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Feature 2: Upload document file with AI validation
exports.uploadAndValidate = [
  requireEncryptionConfig,
  upload.single("documentFile"),
  async (req, res) => {
    let temporaryPlaintext;
    let encryptedFilePath;
    let encryptedFileSaved = false;
    try {
      if (!req.file) {
        return res
          .status(400)
          .json({ success: false, message: "No file uploaded" });
      }

      const { documentId, fieldName } = req.body;
  const plaintextBuffer = req.file.buffer;

      // Confirm this citizen owns the draft they're attaching a file to —
      // without this check any authenticated citizen could upload into
      // another citizen's application by supplying its documentId.
      const { document, citizen, error } = await authorizeDocumentAccess(req, documentId);
      if (error) {
        return res.status(error.status).json({ success: false, message: error.message });
      }
      if (!document) {
        return res.status(404).json({ success: false, message: "Document not found" });
      }
      if (!["draft", "submitted", "under_review", "rejected"].includes(document.status)) {
        return res.status(400).json({ success: false, message: "This application no longer accepts uploads" });
      }

      ensureApplicantNicChecklist(document);
      const checklistItem = document.checklist.find((item) => item.item === fieldName);
      if (!checklistItem) {
        return res.status(400).json({ success: false, message: "The requested checklist item was not found on this application" });
      }

      let slotIndex;
      let replacedFile;
      let uncheckedSameAccountFiles = 0;
      const isTwoPhotoItem = isTwoPhotoRequirement(fieldName);
      if (isTwoPhotoItem) {
        const existingPhotoFiles = (document.uploadedFiles || []).filter((file) => file.fieldName === fieldName);
        if (req.body.slotIndex === undefined || req.body.slotIndex === "") {
          const usedSlots = new Set(existingPhotoFiles.map((file, index) => getFileSlotIndex(file, index)));
          slotIndex = [0, 1].find((candidate) => !usedSlots.has(candidate));
          if (slotIndex === undefined) {
            return res.status(400).json({ success: false, message: "Both passport-photo slots are already filled; choose a slot to replace" });
          }
        } else {
          slotIndex = Number(req.body.slotIndex);
          if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex > 1) {
            return res.status(400).json({ success: false, message: "Passport-photo slot must be 0 or 1; a third photo is not allowed" });
          }
        }

        replacedFile = existingPhotoFiles.find((file, index) => getFileSlotIndex(file, index) === slotIndex);
        const currentHash = hashBuffer(plaintextBuffer);
        for (const [index, existingFile] of existingPhotoFiles.entries()) {
          if (getFileSlotIndex(existingFile, index) === slotIndex) continue;
          const existingHash = getStoredFileHash(existingFile);
          if (!existingHash) uncheckedSameAccountFiles += 1;
          else if (currentHash && existingHash === currentHash) {
            return res.status(400).json({ success: false, message: "The same file cannot fill both passport-photo slots" });
          }
        }
      }

      const owningCitizen = citizen || (await Citizen.findById(document.citizenId));
      temporaryPlaintext = createTemporaryPlaintextFile(
        plaintextBuffer,
        path.extname(req.file.originalname) || ".bin"
      );
      const checks = await runUploadChecks({
        filePath: temporaryPlaintext.filePath,
        fileHash: hashBuffer(plaintextBuffer),
        mimeType: req.file.mimetype,
        fieldName,
        citizen: owningCitizen,
      });
      if (checks.expectedType === "nic") {
        if (checks.duplicateCheck.matched || !(await reserveNicImage(checks.fileHash, owningCitizen?._id))) {
          return res.status(409).json({ success: false, message: NIC_IMAGE_ALREADY_USED });
        }
      }
      if (uncheckedSameAccountFiles && checks.duplicateCheck.status !== "not_applicable") {
        checks.duplicateCheck.status = "unchecked";
        checks.duplicateCheck.uncheckedHistoricalUploads += uncheckedSameAccountFiles;
        checks.validationResult = makeValidationResult({
          aiResult: checks.aiResult || { isValid: null, documentTypeMatch: null, issues: [] },
          expectedType: checks.expectedType,
          ocrResult: checks.ocrResult || { status: "unchecked" },
          duplicateCheck: checks.duplicateCheck,
          fieldName,
        });
      }
      temporaryPlaintext.cleanup();
      temporaryPlaintext = null;

      const encryptedFile = writeEncryptedFile(plaintextBuffer);
      encryptedFilePath = encryptedFile.filePath;

      const documentVerification = {
        expectedType: checks.expectedType,
        detectedType: checks.ocrResult?.detectedType || null,
        typeMatch: checks.ocrResult?.typeMatch ?? null,
        extractedIdNumber: checks.ocrResult?.extractedIdNumber || null,
        nameMatch: checks.ocrResult?.nameMatch || { score: null, flag: null },
        status: checks.ocrResult?.status || "unchecked",
        checkedAt: new Date(),
      };

      const fileEntry = {
        fieldName,
        fileUrl: encryptedFile.filePath,
        fileName: req.file.originalname,
        mimeType: req.file.mimetype,
        ...(isTwoPhotoItem ? { slotIndex } : {}),
        fileHash: checks.fileHash || undefined,
        encryption: {
          ...encryptedFile.metadata,
          ...(replacedFile ? { migrationSourcePath: replacedFile.fileUrl } : {}),
        },
        aiValidation: {
          isValid: checks.validationResult.isValid,
          documentTypeMatch: checks.validationResult.documentTypeMatch,
          summary: checks.validationResult.summary,
          duplicateMatch: checks.validationResult.duplicateMatch,
          duplicateCheckStatus: checks.validationResult.duplicateCheck.status,
          uncheckedHistoricalUploads: checks.validationResult.duplicateCheck.uncheckedHistoricalUploads,
          confidence: checks.validationResult.confidence,
          issues: checks.validationResult.issues,
          checkedAt: new Date(),
        },
        authenticityFlag: checks.authenticityResult?.flag || "unchecked",
        authenticityReasons: checks.authenticityResult?.reasons || [],
        documentVerification,
      };

      const replacedFilePath = replacedFile?.fileUrl;
      if (replacedFile) {
        const replacedIndex = document.uploadedFiles.indexOf(replacedFile);
        document.uploadedFiles.splice(replacedIndex, 1, fileEntry);
      } else {
        document.uploadedFiles.push(fileEntry);
      }
      checklistItem.submitted = isTwoPhotoItem
        ? hasTwoDistinctPhotos(document.uploadedFiles, fieldName)
        : true;
      if (document.status === "rejected" && !(document.uploadedFiles || []).some((file) => file.rejectionReason)) {
        document.status = "under_review";
        document.rejectionReason = undefined;
      }
      await document.save();
      encryptedFileSaved = true;
      if (replacedFilePath && replacedFilePath !== encryptedFile.filePath) {
        try {
          fs.unlinkSync(resolveStoredPath(replacedFilePath));
          fileEntry.encryption.migrationSourcePath = undefined;
          await document.save();
        } catch (_cleanupError) { /* the migration script retries pending source cleanup */ }
      }
      const publicFileEntry = serializeDocument({ uploadedFiles: [fileEntry] }).uploadedFiles[0];

      // Feature 1: readiness band, computed post-save so the wizard can
      // show live progress right after this upload without a second request.
      res.json({
        success: true,
        data: {
          file: publicFileEntry,
          validationResult: checks.validationResult,
          ...computeReadiness(document.checklist),
        },
      });
    } catch (err) {
      const configurationError = err.code === "DOCUMENT_ENCRYPTION_CONFIG";
      res.status(configurationError ? 503 : 500).json({
        success: false,
        ...(configurationError ? { code: err.code, message: err.message } : { message: "Could not securely store uploaded document." }),
      });
    } finally {
      temporaryPlaintext?.cleanup();
      if (encryptedFilePath && !encryptedFileSaved) {
        try { fs.unlinkSync(encryptedFilePath); } catch (_cleanupError) { /* best effort */ }
      }
    }
  },
];

// Create a new document request
exports.createDocument = async (req, res) => {
  try {
    const { documentType, appointmentId } = req.body;
    const citizen = await Citizen.findOne({ userId: req.user._id });
    if (!citizen) {
      return res.status(404).json({ success: false, message: "Citizen profile not found" });
    }

    const catalogService = await ServiceCatalog.findOne({ documentType, active: true }).lean();
    const checklistTemplate = catalogService
      ? { items: catalogService.checklist || [] }
      : getDocumentChecklist(documentType);
    if (!checklistTemplate) {
      return res.status(400).json({ success: false, message: "Unknown document type" });
    }

    const division = citizen.gnDivisionId
      ? await GNDivision.findById(citizen.gnDivisionId).populate({
          path: "assignedOfficerId",
          select: "name archivedAt userId",
          populate: { path: "userId", select: "isActive" },
        })
      : null;
    const assignedOfficer = division?.assignedOfficerId;
    if (!assignedOfficer || assignedOfficer.archivedAt || assignedOfficer.userId?.isActive === false) {
      return res.status(400).json({
        success: false,
        message: "No GN officer is assigned to your division yet. Please try again once an administrator assigns one.",
      });
    }

    const checklist = withApplicantNic(checklistTemplate.items).map((item) => ({
      item: item.label,
      required: item.required,
      submitted: false,
    }));

    const document = await Document.create({
      citizenId: citizen._id,
      gnId: assignedOfficer._id,
      appointmentId: appointmentId || undefined,
      documentType,
      checklist,
    });

    res.status(201).json({ success: true, data: { ...serializeDocument(document), nicVerification: getNicVerification(citizen, document) } });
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
    const documents = await Document.find({ citizenId: citizen._id, deletedByCitizenAt: null }).sort(
      "-createdAt"
    );
    // Recompute two-photo completion from persisted slots and bytes so older
    // one-file records cannot appear complete after refresh.
    const withReadiness = documents.map((doc) => {
      ensureApplicantNicChecklist(doc);
      const data = doc.toObject();
      synchronizePhotoChecklist(data);
      return { ...serializeDocument(data), ...computeReadiness(data.checklist),
        nicVerification: getNicVerification(citizen, data),
        missingReviewDocuments: missingReviewDocuments(data, citizen) };
    });
    res.json({ success: true, data: withReadiness });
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
    const documents = await Document.find({ gnId: gn._id, deletedByCitizenAt: null })
      .populate("citizenId", "fullName nic nicVerification")
      .sort("-createdAt");
    // Feature 1: attach computed readiness/band for the GN review view.
    const withReadiness = documents.map((doc) => ({
      ...serializeDocument(doc),
      ...computeReadiness(doc.checklist),
      nicVerification: getNicVerification(doc.citizenId, doc),
      missingReviewDocuments: missingReviewDocuments(doc, doc.citizenId),
    }));
    res.json({ success: true, data: withReadiness });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Citizen: withdraw an unwanted application from active lists. Keep the
// database record and encrypted evidence for audit; booked visits must be
// cancelled separately so withdrawing never silently discards a booking.
exports.deleteCitizenDocument = async (req, res) => {
  try {
    const citizen = await Citizen.findOne({ userId: req.user._id });
    if (!citizen) return res.status(404).json({ success: false, message: "Citizen profile not found" });
    const filter = {
      _id: req.params.documentId,
      citizenId: citizen._id,
      deletedByCitizenAt: null,
      status: { $in: ["draft", "submitted", "under_review", "rejected"] },
    };
    const document = await Document.findOne(filter);
    if (!document) return res.status(404).json({ success: false, message: "Application not found or cannot be deleted" });
    const activeAppointment = await Appointment.findOne({
      citizenId: citizen._id, documentId: document._id,
      status: { $in: ["pending", "confirmed", "in_progress"] },
    });
    if (activeAppointment) return res.status(409).json({
      success: false, message: "Cancel the appointment for this application before deleting it.",
    });
    const withdrawn = await Document.findOneAndUpdate(filter,
      { $set: { status: "withdrawn", deletedByCitizenAt: new Date() } }, { new: true });
    if (!withdrawn) return res.status(409).json({ success: false, message: "This application changed. Refresh and try again." });
    logAudit(req, {
      action: "document.withdrawn", targetType: "Document", targetId: withdrawn._id,
      description: `Citizen withdrew application ${withdrawn._id}`,
    });
    res.json({ success: true, message: "Application deleted from your active list." });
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

    ensureApplicantNicChecklist(document);
    const nicIssue = applicantNicIssue(document, citizen);
    if (nicIssue) return res.status(409).json({ success: false, message: nicIssue });
    synchronizePhotoChecklist(document);

    document.status = "submitted";
    await document.save();

    req.io.to(`gn_${document.gnId}`).emit("document:submitted", {
      documentId: document._id,
      citizenName: citizen.fullName,
      documentType: document.documentType,
    });

    // Feature 4: notify the reviewing officer of the new submission.
    const gnForSubmit = await GN.findById(document.gnId);
    if (gnForSubmit?.userId) {
      notifyInApp({
        recipientId: gnForSubmit.userId,
        message: `${citizen.fullName} submitted a ${(document.documentType || "").replace(/_/g, " ")} application for review.`,
        type: "document_submitted",
        link: `/gn/documents/${document._id}`,
      });
    }

    res.json({ success: true, data: { ...serializeDocument(document), nicVerification: getNicVerification(citizen, document),
      missingReviewDocuments: missingReviewDocuments(document, citizen) } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GN: Review document.
// Body is either:
//   { status: "approved" }
//   { rejections: [{ fileId, reason }, ...] } — rejects only the listed
//   uploaded files (per-document rejection reasons); the whole Document is
//   only marked "rejected" once at least one per-document rejection exists.
// The officer reviews the uploaded NIC against the registered applicant.
// Email OTP and an NIC number's format alone do not establish ownership.
exports.verifyApplicantNic = async (req, res) => {
  try {
    if (req.body?.confirmed !== true) {
      return res.status(400).json({ success: false, message: "Confirm that you reviewed the uploaded NIC and matched the applicant's name and NIC number" });
    }
    const { document, gn, error } = await authorizeDocumentAccess(req, req.params.documentId);
    if (error) return res.status(error.status).json({ success: false, message: error.message });
    if (!["submitted", "under_review", "rejected"].includes(document.status)) {
      return res.status(400).json({ success: false, message: "Submit the application before NIC verification" });
    }
    const citizen = await Citizen.findById(document.citizenId?._id || document.citizenId);
    if (!citizen) return res.status(404).json({ success: false, message: "Citizen profile not found" });
    const latestCheck = Math.max(0, ...(document.uploadedFiles || [])
      .filter((file) => deriveExpectedType(file.fieldName) === "nic")
      .map((file) => new Date(file.documentVerification?.checkedAt || 0).getTime())
      .filter(Number.isFinite));
    citizen.nicVerification = {
      verifiedNic: normalizeNic(citizen.nic),
      verifiedAt: new Date(Math.max(Date.now(), latestCheck + 1)),
      verifiedBy: gn._id,
    };
    await citizen.save();
    logAudit(req, { action: "citizen.nic_verified", targetType: "Citizen", targetId: citizen._id,
      description: `GN officer confirmed the original NIC for citizen ${citizen._id}` });
    res.json({ success: true, data: getNicVerification(citizen, document) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.reviewDocument = async (req, res) => {
  try {
    const { documentId } = req.params;
    const { status, rejections } = req.body;

    const hasRejections = Array.isArray(rejections) && rejections.length > 0;

    if (status !== "approved" && !hasRejections) {
      return res.status(400).json({
        success: false,
        message: "Provide status: 'approved', or a non-empty rejections array",
      });
    }

    const { document: ownedDocument, error } = await authorizeDocumentAccess(req, documentId);
    if (error) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    const document = await Document.findById(ownedDocument._id).populate("citizenId", "fullName userId");
    if (!["submitted", "under_review"].includes(document.status)) {
      return res.status(400).json({ success: false, message: "Only submitted applications can be reviewed" });
    }

    if (status === "approved" && !hasRejections) {
      const applicant = await Citizen.findById(document.citizenId?._id || document.citizenId);
      if (!applicant || !hasVerifiedNic(applicant) || hasForeignNicUpload(document, applicant)) {
        return res.status(409).json({ success: false, message: "NIC verification pending. The GN officer must confirm the applicant's own NIC before approval." });
      }
      synchronizePhotoChecklist(document);
      // Supporting documents can be requested or uploaded later. They do not
      // block an officer decision once the applicant's NIC is confirmed.
    }

    const appliedReasons = [];

    if (hasRejections) {
      for (const rejection of rejections) {
        const { fileId, reason } = rejection || {};
        if (!fileId || !reason) {
          return res.status(400).json({
            success: false,
            message: "Each rejection requires a fileId and a reason",
          });
        }
        const file = document.uploadedFiles.id
          ? document.uploadedFiles.id(fileId)
          : document.uploadedFiles.find((f) => String(f._id) === String(fileId));
        if (!file) {
          return res.status(400).json({
            success: false,
            message: `File ${fileId} was not found on this document`,
          });
        }
        file.rejectionReason = reason;
        appliedReasons.push(reason);
      }
      document.status = "rejected";
      // Kept for backward compatibility with anything still reading the
      // top-level summary field (e.g. the certificate/email flow below).
      document.rejectionReason = appliedReasons.join(" | ");
    } else {
      document.status = "approved";
      document.approvedAt = new Date();
      document.rejectionReason = undefined;
    }

    await document.save();

    const finalStatus = document.status;
    const reviewedService = await ServiceCatalog.findOne({ documentType: document.documentType }).select('translations.en.name finalAuthority issuesGnCertificate').lean();
    const approvalMessage = reviewedService?.issuesGnCertificate === false
      ? `Your ${reviewedService.translations?.en?.name || document.documentType} application was reviewed by the GN officer. The ${reviewedService.finalAuthority || 'responsible authority'} handles the final document.`
      : `Good news — your ${(document.documentType || "").replace(/_/g, " ")} document has been approved. A certificate will be issued.`;

    // Notify citizen via socket
    req.io
      .to(`citizen_${document.citizenId._id}`)
      .emit("document:status_updated", {
        documentId,
        status: finalStatus,
        rejections: hasRejections ? rejections : undefined,
      });

    const citizen = await Citizen.findById(document.citizenId._id).populate("userId", "email");
    if (citizen?.userId?.email && citizen.notificationPreferences?.email !== false) {
      sendNotificationEmail({
        toEmail: citizen.userId.email,
        toName: citizen.fullName,
        subject: `Document ${finalStatus === "approved" ? "Approved" : "Rejected"} — GN Smart Services`,
        message:
          finalStatus === "approved"
            ? approvalMessage
            : `One or more files in your ${(document.documentType || "").replace(/_/g, " ")} document were rejected.\n\nReason(s): ${appliedReasons.join(" | ")}\n\nPlease correct the issue(s) and resubmit.`,
        type: finalStatus === "approved" ? "document_approved" : "document_rejected",
        recipientUser: citizen.userId._id,
        relatedType: "Document",
        relatedId: document._id,
      });
    }

    // Feature 4: in-app notification — covers both "status changed" and,
    // when rejected, the citizen-facing rejection notice (same recipient,
    // one notification, to avoid duplicates for the same event).
    if (citizen?.userId?._id) {
      notifyInApp({
        recipientId: citizen.userId._id,
        message:
          finalStatus === "approved"
            ? approvalMessage
            : `Your ${(document.documentType || "").replace(/_/g, " ")} document was rejected. Reason(s): ${appliedReasons.join(" | ")}`,
        type: finalStatus === "approved" ? "document_approved" : "document_rejected",
        link: `/citizen/documents/${document._id}`,
      });
    }

    logAudit(req, {
      action: `document.${finalStatus}`,
      targetType: "Document",
      targetId: document._id,
      description: `Document ${finalStatus} for ${document.citizenId.fullName}${appliedReasons.length ? `: ${appliedReasons.join(" | ")}` : ""}`,
      metadata: { status: finalStatus, rejections: hasRejections ? rejections : undefined },
    });

    res.json({ success: true, data: serializeDocument(document) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Citizen: Resubmit ONE previously-uploaded file on a non-draft Document.
// Clears that file's rejection reason, resets its authenticityFlag, and
// re-runs the authenticity triage. Leaves every other uploadedFiles entry
// untouched. If this was the last outstanding rejected file, flips the
// overall Document status back to "under_review".
exports.resubmitFile = [
  requireEncryptionConfig,
  upload.single("documentFile"),
  async (req, res) => {
    let temporaryPlaintext;
    let encryptedFilePath;
    let encryptedFileSaved = false;
    try {
      if (!req.file) {
        return res.status(400).json({ success: false, message: "No file uploaded" });
      }

      const { documentId, fileId } = req.params;
      const plaintextBuffer = req.file.buffer;

      const { document, citizen, error } = await authorizeDocumentAccess(req, documentId);
      if (error) {
        return res.status(error.status).json({ success: false, message: error.message });
      }
      if (document.status === "draft") {
        return res.status(400).json({
          success: false,
          message: "Document must be submitted before a file can be resubmitted",
        });
      }

      const file = document.uploadedFiles.id
        ? document.uploadedFiles.id(fileId)
        : document.uploadedFiles.find((f) => String(f._id) === String(fileId));
      if (!file) {
        return res.status(404).json({ success: false, message: "File not found on this document" });
      }

      const oldFilePath = file.fileUrl;
      const owningCitizen = citizen || (await Citizen.findById(document.citizenId));
      temporaryPlaintext = createTemporaryPlaintextFile(
        plaintextBuffer,
        path.extname(req.file.originalname) || ".bin"
      );
      const checks = await runUploadChecks({
        filePath: temporaryPlaintext.filePath,
        fileHash: hashBuffer(plaintextBuffer),
        mimeType: req.file.mimetype,
        fieldName: file.fieldName,
        citizen: owningCitizen,
      });
      if (checks.expectedType === "nic") {
        if (checks.duplicateCheck.matched || !(await reserveNicImage(checks.fileHash, owningCitizen?._id))) {
          return res.status(409).json({ success: false, message: NIC_IMAGE_ALREADY_USED });
        }
      }

      if (isTwoPhotoRequirement(file.fieldName)) {
        const peerPhotoFiles = (document.uploadedFiles || []).filter(
          (existingFile) => existingFile.fieldName === file.fieldName && String(existingFile._id) !== String(fileId)
        );
        for (const peerFile of peerPhotoFiles) {
          const peerHash = getStoredFileHash(peerFile);
          if (peerHash && checks.fileHash && peerHash === checks.fileHash) {
            return res.status(400).json({ success: false, message: "The same file cannot fill both passport-photo slots" });
          }
          if (!peerHash && checks.duplicateCheck.status !== "not_applicable") {
            checks.duplicateCheck.status = "unchecked";
            checks.duplicateCheck.uncheckedHistoricalUploads += 1;
            checks.validationResult = makeValidationResult({
              aiResult: checks.aiResult || { isValid: null, documentTypeMatch: null, issues: [] },
              expectedType: checks.expectedType,
              ocrResult: checks.ocrResult || { status: "unchecked" },
              duplicateCheck: checks.duplicateCheck,
              fieldName: file.fieldName,
            });
          }
        }
      }

      temporaryPlaintext.cleanup();
      temporaryPlaintext = null;
      const encryptedFile = writeEncryptedFile(plaintextBuffer);
      encryptedFilePath = encryptedFile.filePath;

      file.fileUrl = encryptedFile.filePath;
      file.fileName = req.file.originalname;
      file.mimeType = req.file.mimetype;
      file.fileHash = checks.fileHash || undefined;
      file.encryption = {
        ...encryptedFile.metadata,
        ...(oldFilePath ? { migrationSourcePath: oldFilePath } : {}),
      };
      file.rejectionReason = undefined;
      file.authenticityFlag = checks.authenticityResult?.flag || "unchecked";
      file.authenticityReasons = checks.authenticityResult?.reasons || [];
      file.aiValidation = {
        isValid: checks.validationResult.isValid,
        documentTypeMatch: checks.validationResult.documentTypeMatch,
        summary: checks.validationResult.summary,
        duplicateMatch: checks.validationResult.duplicateMatch,
        duplicateCheckStatus: checks.validationResult.duplicateCheck.status,
        uncheckedHistoricalUploads: checks.validationResult.duplicateCheck.uncheckedHistoricalUploads,
        confidence: checks.validationResult.confidence,
        issues: checks.validationResult.issues,
        checkedAt: new Date(),
      };
      file.documentVerification = {
        expectedType: checks.expectedType,
        detectedType: checks.ocrResult?.detectedType || null,
        typeMatch: checks.ocrResult?.typeMatch ?? null,
        extractedIdNumber: checks.ocrResult?.extractedIdNumber || null,
        nameMatch: checks.ocrResult?.nameMatch || { score: null, flag: null },
        status: checks.ocrResult?.status || "unchecked",
        checkedAt: new Date(),
      };

      const wasRejected = document.status === "rejected";
      if (wasRejected) {
        const stillRejected = document.uploadedFiles.some(
          (f) => String(f._id) !== String(fileId) && f.rejectionReason
        );
        if (!stillRejected) {
          document.status = "under_review";
          document.rejectionReason = undefined;
        }
      }

      await document.save();
      encryptedFileSaved = true;

      if (oldFilePath && oldFilePath !== encryptedFile.filePath) {
        try {
          fs.unlinkSync(resolveStoredPath(oldFilePath));
          file.encryption.migrationSourcePath = undefined;
          await document.save();
        } catch (_cleanupError) { /* the migration script retries pending source cleanup */ }
      }

      // Feature 4: notify the reviewing officer that a document was resubmitted.
      const gn = await GN.findById(document.gnId);
      if (gn?.userId) {
        notifyInApp({
          recipientId: gn.userId,
          message: `${owningCitizen?.fullName || "A citizen"} resubmitted "${file.fieldName}" for their ${(document.documentType || "").replace(/_/g, " ")} application.`,
          type: "document_resubmitted",
          link: `/gn/documents/${document._id}`,
        });
      }

      res.json({
        success: true,
        data: {
          file: serializeDocument({ uploadedFiles: [file] }).uploadedFiles[0],
          validationResult: checks.validationResult,
          documentStatus: document.status,
        },
      });
    } catch (err) {
      const configurationError = err.code === "DOCUMENT_ENCRYPTION_CONFIG";
      res.status(configurationError ? 503 : 500).json({
        success: false,
        ...(configurationError ? { code: err.code, message: err.message } : { message: "Could not securely store resubmitted document." }),
      });
    } finally {
      temporaryPlaintext?.cleanup();
      if (encryptedFilePath && !encryptedFileSaved) {
        try { fs.unlinkSync(encryptedFilePath); } catch (_cleanupError) { /* best effort */ }
      }
    }
  },
];

// Public: fetch the system's certificate-signing public key (PEM). No auth —
// this is what makes offline verification possible for anyone holding a
// certificate, not just logged-in users.
exports.getPublicKey = (req, res) => {
  res.setHeader("Content-Type", "text/plain");
  res.send(getPublicKeyPem());
};

// Public: verify a certificate's signature (e.g. from a scanned QR code's
// JSON payload: { certificateNumber, payload, signature }). This is a
// convenience/online check; the same verification can be done fully offline
// with scripts/verifyCertificate.js and the public key alone.
exports.verifyCertificate = (req, res) => {
  try {
    const { payload, signature } = req.body;
    if (!payload || !signature) {
      return res.status(400).json({ success: false, message: "payload and signature are required" });
    }

    const isValid = verifySignature(payload, signature, getPublicKeyPem());
    res.json({ success: true, data: { valid: isValid } });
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

    let absolutePath;
    try {
      absolutePath = resolveStoredPath(file.fileUrl);
    } catch (_pathError) {
      return res.status(404).json({ success: false, message: "Document is not available in private storage" });
    }
    if (!fs.existsSync(absolutePath)) {
      return res.status(404).json({ success: false, message: "File is no longer available on the server" });
    }

    const storedBytes = fs.readFileSync(absolutePath);
    // Legacy files remain accessible only through this authenticated endpoint
    // until the migration script encrypts them.
    const plaintext = file.encryption?.algorithm
      ? decryptBuffer(storedBytes, file.encryption)
      : storedBytes;
    const disposition = req.query.disposition === "inline" ? "inline" : "attachment";
    const safeFileName = path.basename(file.fileName || "document").replace(/["\r\n]/g, "_");
    res.setHeader("Content-Type", file.mimeType || "application/octet-stream");
    res.setHeader("Content-Disposition", `${disposition}; filename="${safeFileName}"`);
    res.setHeader("Content-Length", plaintext.length);
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(plaintext);
  } catch (err) {
    if (err.code === "DOCUMENT_ENCRYPTION_CONFIG") {
      return res.status(503).json({ success: false, code: err.code, message: err.message });
    }
    const authenticationFailure = /authentication failed/i.test(err.message);
    res.status(authenticationFailure ? 422 : 500).json({
      success: false,
      message: authenticationFailure ? "Document verification failed; the file was not opened." : "Could not securely open this document.",
    });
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

    const catalogService = await ServiceCatalog.findOne({ documentType: document.documentType }).select('issuesGnCertificate').lean();
    if (catalogService?.issuesGnCertificate === false) {
      return res.status(400).json({ success: false, message: 'The GN officer reviews this application; the responsible authority issues the final document.' });
    }

    const citizen = await Citizen.findById(document.citizenId);
    const gn = await GN.findById(document.gnId);

    // Generate certificate metadata (certificate number + digital signature) once.
    if (!document.certificate?.certificateNumber) {
      const certificateNumber = `GN-${(gn?.gnCode || "CERT").replace(/[^A-Z0-9]/gi, "")}-${document._id
        .toString()
        .slice(-6)
        .toUpperCase()}`;

      // Kept for backward compatibility with any already-issued certificates
      // that only carry the plain hash.
      const legacyPayload = `${document._id}|${document.documentType}|${citizen?.nic}|${document.approvedAt}`;
      const signatureHash = crypto.createHash("sha256").update(legacyPayload).digest("hex");

      const { payload: signedPayload, signature } = signCertificateData({
        certificateNumber,
        documentId: document._id.toString(),
        documentType: document.documentType,
        nic: citizen?.nic,
        citizenName: citizen?.fullName,
        gnCode: gn?.gnCode,
        approvedAt: document.approvedAt,
      });

      document.certificate = {
        certificateNumber,
        issuedAt: new Date(),
        signatureHash,
        signedPayload,
        signature,
      };
      await document.save();
    }

    const checklistTemplate = getDocumentChecklist(document.documentType);
    const title = checklistTemplate?.title || document.documentType.replace(/_/g, " ");

    // QR payload carries everything a verifier needs to check the signature
    // offline (payload + signature); the public key is fetched once from
    // GET /api/documents/public-key or bundled with a verifier tool.
    const verificationQrPayload = JSON.stringify({
      certificateNumber: document.certificate.certificateNumber,
      payload: document.certificate.signedPayload,
      signature: document.certificate.signature,
    });
    const verificationQrDataUrl = await QRCode.toDataURL(verificationQrPayload, {
      errorCorrectionLevel: "M",
      width: 200,
    });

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

    doc.fontSize(9).font("Helvetica-Bold").text("Digital Signature (RSA-2048/SHA-256): ");
    doc.font("Courier").fontSize(7).text(document.certificate.signature, { width: 470 });
    doc.moveDown(0.5);
    doc.fontSize(8).font("Helvetica").fillColor("#666666").text(
      "This certificate is cryptographically signed. Scan the QR code below, or use the GN system's public key and verification tool, to confirm authenticity offline — without contacting the server."
    );
    doc.moveDown(0.5);

    const qrImageBuffer = Buffer.from(verificationQrDataUrl.split(",")[1], "base64");
    doc.image(qrImageBuffer, { fit: [110, 110], align: "left" });

    doc.end();
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
