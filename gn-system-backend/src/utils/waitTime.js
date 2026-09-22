const Appointment = require("../models/Appointment.model");

// Feature 3: average real service duration per document type, computed from
// completed appointments that went through the queue (queueServedAt set).
// duration = completedAt (updatedAt) - queueServedAt, averaged per type.
// Falls back to 15 minutes when a type has no completed queue history yet —
// a documented assumption, not a fabricated baseline. Durations outside
// (0, 180] minutes are discarded as bad data (e.g. a stale test record),
// not real single-visit service times.
const DEFAULT_SERVICE_MINUTES = 15;

const getAvgServiceMinutes = async (documentType) => {
  const completed = await Appointment.find({
    documentType,
    status: "completed",
    queueServedAt: { $exists: true, $ne: null },
  }).select("queueServedAt updatedAt");

  const durations = completed
    .map((a) => (a.updatedAt - a.queueServedAt) / 60000)
    .filter((mins) => mins > 0 && mins <= 180);

  if (durations.length === 0) return DEFAULT_SERVICE_MINUTES;

  const avg = durations.reduce((sum, m) => sum + m, 0) / durations.length;
  return Math.round(avg);
};

module.exports = { getAvgServiceMinutes, DEFAULT_SERVICE_MINUTES };
