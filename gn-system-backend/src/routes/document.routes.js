const express = require("express");
const router = express.Router();
const {
  getChecklist,
  uploadAndValidate,
  createDocument,
  getCitizenDocuments,
  getGNDocuments,
  submitDocument,
  deleteCitizenDocument,
  reviewDocument,
  verifyApplicantNic,
  resubmitFile,
  downloadFile,
  downloadCertificate,
  getPublicKey,
  verifyCertificate,
} = require("../controllers/document.controller");
const { protect, authorize } = require("../middlewares/auth.middleware");

// Public — no auth. Lets anyone (not just logged-in users) verify a
// certificate's digital signature, which is the point of the feature.
router.get("/public-key", getPublicKey);
router.post("/verify-certificate", verifyCertificate);

router.use(protect);
router.get("/checklist/:documentType", getChecklist);           // Feature 2
router.post("/", authorize("citizen"), createDocument);
router.get("/mine", authorize("citizen"), getCitizenDocuments);
router.delete("/:documentId", authorize("citizen"), deleteCitizenDocument);
router.get("/gn", authorize("gn"), getGNDocuments);
router.post("/upload-validate", authorize("citizen"), uploadAndValidate); // Feature 2 AI
router.patch("/:documentId/submit", authorize("citizen"), submitDocument);
router.patch("/:documentId/review", authorize("gn"), reviewDocument);
router.patch("/:documentId/verify-nic", authorize("gn"), verifyApplicantNic);
router.post("/:documentId/files/:fileId/resubmit", authorize("citizen"), resubmitFile); // Feature 3
router.get("/:documentId/files/:fileId/download", authorize("citizen", "gn", "admin"), downloadFile);
router.get("/:documentId/certificate", authorize("citizen", "gn", "admin"), downloadCertificate);

module.exports = router;
