// ─── routes/appointment.routes.js ────────────────────────────────────────────
const express = require("express");
const router = express.Router();
const {
  bookAppointment,
  getMyAppointments,
  getGNAppointments,
  getAvailableSlots,
  recommendSlot,
  cancelAppointment,
  updateAppointmentStatus,
  rejectAppointment,
  rescheduleAppointment,
  signAppointment,
} = require("../controllers/appointment.controller");
const { protect, authorize } = require("../middlewares/auth.middleware");

router.use(protect);
router.get("/slots", getAvailableSlots);                        // public-ish
router.get("/recommend-slot", authorize("citizen"), recommendSlot); // Feature 4
router.post("/", authorize("citizen"), bookAppointment);
router.get("/mine", authorize("citizen"), getMyAppointments);
router.delete("/:appointmentId", authorize("citizen"), cancelAppointment);
router.get("/gn", authorize("gn"), getGNAppointments);
router.patch("/:appointmentId/status", authorize("gn"), updateAppointmentStatus);
router.patch("/:appointmentId/reject", authorize("gn"), rejectAppointment);
router.patch("/:appointmentId/reschedule", authorize("citizen", "gn"), rescheduleAppointment);
router.post("/sign", authorize("gn"), signAppointment);         // Feature 4

module.exports = router;
