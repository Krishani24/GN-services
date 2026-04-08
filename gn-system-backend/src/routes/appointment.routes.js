// ─── routes/appointment.routes.js ────────────────────────────────────────────
const express = require("express");
const router = express.Router();
const {
  bookAppointment,
  getMyAppointments,
  getGNAppointments,
  getAvailableSlots,
  cancelAppointment,
  signAppointment,
} = require("../controllers/appointment.controller");
const { protect, authorize } = require("../middlewares/auth.middleware");

router.use(protect);
router.get("/slots", getAvailableSlots);                        // public-ish
router.post("/", authorize("citizen"), bookAppointment);
router.get("/mine", authorize("citizen"), getMyAppointments);
router.delete("/:appointmentId", authorize("citizen"), cancelAppointment);
router.get("/gn", authorize("gn"), getGNAppointments);
router.post("/sign", authorize("gn"), signAppointment);         // Feature 4

module.exports = router;
