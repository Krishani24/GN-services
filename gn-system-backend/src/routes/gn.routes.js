const express = require("express");
const router = express.Router();
const {
  getAll,
  getDashboard,
  toggleStatus,
  getCitizens,
  setupMFA,
  enableMFA,
  getPublicStatus,
  getProfile,
  updateProfile,
  getWorkload,
  getDutySchedule,
  updateDutySchedule,
} = require("../controllers/gn.controller");
const { protect, authorize } = require("../middlewares/auth.middleware");

// Public
router.get("/", getAll);
router.get("/:gnId/status", getPublicStatus);

// GN only
router.use(protect, authorize("gn"));
router.get("/dashboard", getDashboard);
router.get("/profile", getProfile);
router.patch("/profile", updateProfile);
router.patch("/status", toggleStatus);        // Feature 1
router.get("/citizens", getCitizens);
router.post("/mfa/setup", setupMFA);          // Feature 4
router.post("/mfa/enable", enableMFA);        // Feature 4
router.get("/workload", getWorkload);         // Feature 2
router.get("/duty-schedule", getDutySchedule);       // Feature 2
router.patch("/duty-schedule", updateDutySchedule);  // Feature 2

module.exports = router;
