// ── controllers/queue.controller.js ──────────────────────────────────────────
// MongoDB-backed virtual queue. No external service (Redis) required — this
// keeps the queue feature working reliably in dev, demo, and production
// without needing a separately-running Redis instance.
const Appointment = require("../models/Appointment.model");
const Citizen = require("../models/Citizen.model");
const GN = require("../models/GN.model");
const { getAvgServiceMinutes } = require("../utils/waitTime");

// Normalize a date string/Date to the start-of-day boundaries used to scope
// a queue to "this GN, this day".
const dayBounds = (date) => {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const end = new Date(date);
  end.setHours(23, 59, 59, 999);
  return { start, end };
};

// Recompute and broadcast queue positions for everyone currently in a GN's
// queue for a given day, in join order (oldest queueEnteredAt = front).
const recomputeAndBroadcast = async (io, gnId, dateKey) => {
  const { start, end } = dayBounds(dateKey);
  const inQueue = await Appointment.find({
    gnId,
    appointmentDate: { $gte: start, $lte: end },
    inQueue: true,
  })
    .sort("queueEnteredAt")
    .populate("citizenId", "_id fullName");

  for (let i = 0; i < inQueue.length; i++) {
    const appt = inQueue[i];
    const position = i + 1;
    if (appt.queuePosition !== position) {
      appt.queuePosition = position;
      await appt.save();
    }
    if (appt.citizenId && io) {
      io.to(`citizen_${appt.citizenId._id}`).emit("queue:position_updated", {
        appointmentId: appt._id,
        position,
        total: inQueue.length,
        message:
          position === 1
            ? "It's your turn! Please proceed to the office."
            : `${position - 1} people ahead of you`,
      });
    }
  }

  // Also notify the GN officer's own room so their Queue Management screen
  // updates live. Previously this only ever reached the specific citizen who
  // joined/moved in the queue, so the officer's page never refreshed without
  // a manual reload.
  if (io) {
    io.to(`gn_${gnId}`).emit("queue:position_updated", {
      gnId,
      total: inQueue.length,
    });
  }

  return inQueue;
};

// Citizen: Join virtual queue
exports.joinQueue = async (req, res) => {
  try {
    const { appointmentId } = req.body;
    const appointment = await Appointment.findById(appointmentId).populate(
      "gnId citizenId"
    );

    if (!appointment) {
      return res
        .status(404)
        .json({ success: false, message: "Appointment not found" });
    }

    // Confirm this citizen owns the appointment — without this check any
    // authenticated citizen could queue (and later be served ahead of/instead
    // of) another citizen's appointment by guessing its id.
    const citizen = await Citizen.findOne({ userId: req.user._id });
    if (!citizen || String(appointment.citizenId._id) !== String(citizen._id)) {
      return res.status(403).json({ success: false, message: "Not authorized to queue this appointment" });
    }

    if (!["pending", "confirmed"].includes(appointment.status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot join queue — appointment status is "${appointment.status}".`,
      });
    }

    if (appointment.inQueue) {
      return res.status(409).json({
        success: false,
        message: "You are already in the queue for this appointment.",
      });
    }

    appointment.inQueue = true;
    appointment.queueEnteredAt = new Date();
    appointment.queueServedAt = undefined;
    await appointment.save();

    const dateKey = appointment.appointmentDate.toISOString().split("T")[0];
    const queue = await recomputeAndBroadcast(req.io, appointment.gnId._id, dateKey);
    const mine = queue.find((a) => a._id.toString() === appointment._id.toString());

    const avgServiceMinutes = await getAvgServiceMinutes(appointment.documentType);

    res.json({
      success: true,
      data: {
        position: mine ? mine.queuePosition : 1,
        total: queue.length,
        avgServiceMinutes,
        estimatedWaitMinutes: mine ? (mine.queuePosition - 1) * avgServiceMinutes : 0,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Get current queue status for a GN on a given date
exports.getQueueStatus = async (req, res) => {
  try {
    const { gnId, date } = req.params;
    const { start, end } = dayBounds(date);

    const queue = await Appointment.find({
      gnId,
      appointmentDate: { $gte: start, $lte: end },
      inQueue: true,
    })
      .sort("queuePosition")
      .populate("citizenId", "fullName")
      .select("_id queuePosition queueEnteredAt citizenId documentType timeSlot");

    // Feature 3: per-row estimated wait, using each citizen's own service
    // type's real average duration (falls back to 15 min with no history).
    const avgCache = new Map();
    const queueWithWait = await Promise.all(
      queue.map(async (appt) => {
        if (!avgCache.has(appt.documentType)) {
          avgCache.set(appt.documentType, await getAvgServiceMinutes(appt.documentType));
        }
        const avgServiceMinutes = avgCache.get(appt.documentType);
        return {
          ...appt.toObject(),
          avgServiceMinutes,
          estimatedWaitMinutes: (appt.queuePosition - 1) * avgServiceMinutes,
        };
      })
    );

    res.json({
      success: true,
      data: { total: queueWithWait.length, queue: queueWithWait },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GN: Call next person in queue
exports.callNext = async (req, res) => {
  try {
    const { gnId, date } = req.body;

    // Confirm the calling officer actually owns this queue — without this
    // check any authenticated "gn" could advance/serve another officer's
    // queue by passing their gnId in the request body.
    const gn = await GN.findOne({ userId: req.user._id });
    if (!gn || String(gn._id) !== String(gnId)) {
      return res.status(403).json({ success: false, message: "Not authorized to manage this queue" });
    }

    const { start, end } = dayBounds(date);

    const next = await Appointment.findOne({
      gnId,
      appointmentDate: { $gte: start, $lte: end },
      inQueue: true,
    })
      .sort("queueEnteredAt")
      .populate("citizenId");

    if (!next) {
      return res.json({ success: true, message: "Queue is empty" });
    }

    next.inQueue = false;
    next.queueServedAt = new Date();
    next.status = "in_progress";
    next.queuePosition = undefined;
    await next.save();

    if (next.citizenId) {
      req.io.to(`citizen_${next.citizenId._id}`).emit("queue:called", {
        appointmentId: next._id,
        message: "It's your turn! Please proceed to the office.",
      });
    }

    const remaining = await recomputeAndBroadcast(req.io, gnId, date);

    res.json({
      success: true,
      data: { servedAppointmentId: next._id, remainingCount: remaining.length },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Citizen: Get my queue position
exports.getMyPosition = async (req, res) => {
  try {
    const { appointmentId } = req.params;
    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) {
      return res.status(404).json({ success: false, message: "Appointment not found" });
    }

    const citizen = await Citizen.findOne({ userId: req.user._id });
    if (!citizen || String(appointment.citizenId) !== String(citizen._id)) {
      return res.status(403).json({ success: false, message: "Not authorized to view this appointment's queue position" });
    }

    if (!appointment.inQueue) {
      return res.json({ success: true, data: { inQueue: false } });
    }

    const { start, end } = dayBounds(appointment.appointmentDate);
    const total = await Appointment.countDocuments({
      gnId: appointment.gnId,
      appointmentDate: { $gte: start, $lte: end },
      inQueue: true,
    });

    const avgServiceMinutes = await getAvgServiceMinutes(appointment.documentType);

    res.json({
      success: true,
      data: {
        inQueue: true,
        position: appointment.queuePosition || 1,
        total,
        avgServiceMinutes,
        estimatedWaitMinutes: ((appointment.queuePosition || 1) - 1) * avgServiceMinutes,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
