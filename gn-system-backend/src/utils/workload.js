const Appointment = require("../models/Appointment.model");
const Document = require("../models/Document.model");

/**
 * Feature 2: GN workload for today.
 * score = today's appointments (pending/confirmed/in_progress) + documents awaiting review (submitted)
 * band thresholds (LOW <=3, MED 4-8, HIGH >8) are a documented assumption — there is no
 * historical per-officer capacity data yet to calibrate against.
 */
const computeWorkload = async (gnId) => {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date();
  endOfDay.setHours(23, 59, 59, 999);

  const [appointmentsToday, docsToVerify] = await Promise.all([
    Appointment.countDocuments({
      gnId,
      appointmentDate: { $gte: startOfDay, $lte: endOfDay },
      status: { $in: ["pending", "confirmed", "in_progress"] },
    }),
    Document.countDocuments({ gnId, status: "submitted" }),
  ]);

  const score = appointmentsToday + docsToVerify;
  const band = score <= 3 ? "LOW" : score <= 8 ? "MED" : "HIGH";

  return { score, appointmentsToday, docsToVerify, band };
};

module.exports = { computeWorkload };
