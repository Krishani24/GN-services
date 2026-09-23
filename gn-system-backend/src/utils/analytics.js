const Appointment = require("../models/Appointment.model");
const Document = require("../models/Document.model");

/**
 * Feature 5: Admin Analytics Dashboard — every figure here is a live
 * aggregate over the real Appointment/Document collections. There is no
 * historical "before digital workflow" dataset, so no before/after
 * comparison is computed or simulated.
 */
const computeAnalytics = async () => {
  const [
    total,
    completed,
    cancelled,
    pending,
    perService,
    mostRequestedServices,
    perDivision,
    docApproved,
    docRejected,
    peakHours,
  ] = await Promise.all([
    Appointment.countDocuments(),
    Appointment.countDocuments({ status: "completed" }),
    Appointment.countDocuments({ status: "cancelled" }),
    Appointment.countDocuments({ status: { $in: ["pending", "confirmed", "in_progress"] } }),

    // Avg processing time (days) per service, from completed appointments
    // only — those are the only ones with a real end-to-end duration.
    Appointment.aggregate([
      { $match: { status: "completed" } },
      {
        $project: {
          documentType: 1,
          processingDays: { $divide: [{ $subtract: ["$updatedAt", "$createdAt"] }, 1000 * 60 * 60 * 24] },
        },
      },
      { $group: { _id: "$documentType", avgProcessingDays: { $avg: "$processingDays" }, count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),

    // Most-requested services — across all appointments regardless of status.
    Appointment.aggregate([
      { $group: { _id: "$documentType", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),

    // Requests per division — Appointment has no division field of its own,
    // so join through the officer (GN) it was booked with.
    Appointment.aggregate([
      { $lookup: { from: "gns", localField: "gnId", foreignField: "_id", as: "gn" } },
      { $unwind: "$gn" },
      { $group: { _id: "$gn.divisionName", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),

    Document.countDocuments({ status: "approved" }),
    Document.countDocuments({ status: "rejected" }),

    // Peak hours — real booking demand by hour of day, excluding cancelled
    // slots (a cancelled booking didn't generate real foot traffic).
    // timeSlot is formatted "HH:MM - HH:MM"; the first two characters are
    // always a zero-padded 24h hour.
    Appointment.aggregate([
      { $match: { status: { $ne: "cancelled" } } },
      { $project: { hour: { $toInt: { $substrBytes: ["$timeSlot", 0, 2] } } } },
      { $group: { _id: "$hour", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
  ]);

  const docDecided = docApproved + docRejected;

  return {
    requestStats: { total, completed, pending, cancelled },
    avgProcessingTimePerService: perService.map((s) => ({
      documentType: s._id,
      avgProcessingDays: Math.round(s.avgProcessingDays * 10) / 10,
      count: s.count,
    })),
    mostRequestedServices: mostRequestedServices.map((s) => ({ documentType: s._id, count: s.count })),
    requestsPerDivision: perDivision.map((d) => ({ division: d._id || "Unassigned", count: d.count })),
    docRejectionRate: docDecided === 0 ? 0 : Math.round((docRejected / docDecided) * 1000) / 10,
    docApproved,
    docRejected,
    cancellationRate: total === 0 ? 0 : Math.round((cancelled / total) * 1000) / 10,
    peakHours: peakHours.map((h) => ({ hour: h._id, count: h.count })),
  };
};

module.exports = { computeAnalytics };
