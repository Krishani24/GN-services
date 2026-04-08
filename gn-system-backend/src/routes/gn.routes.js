const express = require("express");
const router = express.Router();
const {
  getDashboard,
  toggleStatus,
  getCitizens,
  setupMFA,
  enableMFA,
  getPublicStatus,
} = require("../controllers/gn.controller");
const { protect, authorize } = require("../middlewares/auth.middleware");

// Public
router.get("/:gnId/status", getPublicStatus);

// GN only
router.use(protect, authorize("gn"));
router.get("/dashboard", getDashboard);
router.patch("/status", toggleStatus);        // Feature 1
router.get("/citizens", getCitizens);
router.post("/mfa/setup", setupMFA);          // Feature 4
router.post("/mfa/enable", enableMFA);        // Feature 4

module.exports = router;
