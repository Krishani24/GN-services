const express = require("express");
const router = express.Router();
const { protect, authorize } = require("../middlewares/auth.middleware");
const {
  getAdminOverview,
  getCitizens,
  getOfficers,
  getDivisionAssignments,
  getDistrictOverview,
  assignDivisionOfficer,
  getDivisions,
  getServices,
  getReports,
  getAnalytics,
  getReportsSummary,
  getAuditLogs,
  createOfficer,
  updateCitizenStatus,
  updateOfficerStatus,
  deleteOfficer,
  updateOfficerDutySchedule,
} = require("../controllers/admin.controller");
const {
  getRegistrationsOverTime,
  getRequestsByDivision,
  getProcessingTime,
  getAnalyticsSummary,
} = require("../controllers/analytics.controller");

router.use(protect, authorize("admin"));

router.get("/overview", getAdminOverview);
router.get("/citizens", getCitizens);
router.get("/officers", getOfficers);
router.get("/division-assignments", getDivisionAssignments);
router.get("/district-overview", getDistrictOverview);
router.patch("/divisions/:divisionId/officer", assignDivisionOfficer);
router.post("/officers", createOfficer);
router.get("/divisions", getDivisions);
router.get("/services", getServices);
router.get("/reports", getReports);
router.get("/analytics", getAnalytics);
router.get("/reports/summary", getReportsSummary);
router.get("/audit-logs", getAuditLogs);
router.get("/analytics/registrations-over-time", getRegistrationsOverTime);
router.get("/analytics/requests-by-division", getRequestsByDivision);
router.get("/analytics/processing-time", getProcessingTime);
router.get("/analytics/summary", getAnalyticsSummary);
router.patch("/citizens/:citizenId/status", updateCitizenStatus);
router.patch("/officers/:officerId/status", updateOfficerStatus);
router.delete("/officers/:officerId", deleteOfficer);
router.patch("/officers/:officerId/duty-schedule", updateOfficerDutySchedule);

module.exports = router;
