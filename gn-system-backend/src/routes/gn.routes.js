const express = require("express");
const router = express.Router();
const {
  getAll,
  getDashboard,
  toggleStatus,
  getCitizens,
  getPublicStatus,
  getProfile,
  updateProfile,
  getWorkload,
  getDutySchedule,
  updateDutySchedule,
} = require("../controllers/gn.controller");
const { protect, authorize } = require("../middlewares/auth.middleware");
const { getResidents, createResident } = require("../controllers/resident.controller");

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
router.get("/residents", getResidents);
router.post("/residents", createResident);
router.get("/workload", getWorkload);         // Feature 2
router.get("/duty-schedule", getDutySchedule);       // Feature 2
router.patch("/duty-schedule", updateDutySchedule);  // Feature 2

module.exports = router;
