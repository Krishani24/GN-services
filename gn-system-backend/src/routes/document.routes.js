const express = require("express");
const router = express.Router();
const {
  getChecklist,
  uploadAndValidate,
  createDocument,
  getCitizenDocuments,
  getGNDocuments,
  submitDocument,
  reviewDocument,
  downloadFile,
  downloadCertificate,
} = require("../controllers/document.controller");
const { protect, authorize } = require("../middlewares/auth.middleware");

router.use(protect);
router.get("/checklist/:documentType", getChecklist);           // Feature 2
router.post("/", authorize("citizen"), createDocument);
router.get("/mine", authorize("citizen"), getCitizenDocuments);
router.get("/gn", authorize("gn"), getGNDocuments);
router.post("/upload-validate", authorize("citizen"), uploadAndValidate); // Feature 2 AI
router.patch("/:documentId/submit", authorize("citizen"), submitDocument);
router.patch("/:documentId/review", authorize("gn"), reviewDocument);
router.get("/:documentId/files/:fileId/download", authorize("citizen", "gn", "admin"), downloadFile);
router.get("/:documentId/certificate", authorize("citizen", "gn", "admin"), downloadCertificate);

module.exports = router;
