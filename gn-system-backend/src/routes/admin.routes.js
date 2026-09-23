const express = require("express");
const router = express.Router();
const { protect, authorize } = require("../middlewares/auth.middleware");
const {
  getAdminOverview,
  getCitizens,
  getOfficers,
  getDivisions,
  getServices,
  getReports,
  getAnalytics,
  getAuditLogs,
  createOfficer,
  updateCitizenStatus,
  updateOfficerStatus,
  updateOfficerDutySchedule,
} = require("../controllers/admin.controller");

router.use(protect, authorize("admin"));

router.get("/overview", getAdminOverview);
router.get("/citizens", getCitizens);
router.get("/officers", getOfficers);
router.post("/officers", createOfficer);
router.get("/divisions", getDivisions);
router.get("/services", getServices);
router.get("/reports", getReports);
router.get("/analytics", getAnalytics);
router.get("/audit-logs", getAuditLogs);
router.patch("/citizens/:citizenId/status", updateCitizenStatus);
router.patch("/officers/:officerId/status", updateOfficerStatus);
router.patch("/officers/:officerId/duty-schedule", updateOfficerDutySchedule);

module.exports = router;
