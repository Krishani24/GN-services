const express = require("express");
const router = express.Router();
const {
  getChecklist,
  uploadAndValidate,
  createDocument,
  getCitizenDocuments,
  reviewDocument,
} = require("../controllers/document.controller");
const { protect, authorize } = require("../middlewares/auth.middleware");

router.use(protect);
router.get("/checklist/:documentType", getChecklist);           // Feature 2
router.post("/", authorize("citizen"), createDocument);
router.get("/mine", authorize("citizen"), getCitizenDocuments);
router.post("/upload-validate", authorize("citizen"), uploadAndValidate); // Feature 2 AI
router.patch("/:documentId/review", authorize("gn"), reviewDocument);

module.exports = router;
