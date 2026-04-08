let redis;
try {
  redis = require("../config/redis");
} catch (e) {
  redis = null;
}

const Appointment = require("../models/Appointment.model");
const Citizen = require("../models/Citizen.model");

const QUEUE_KEY = (gnId, date) => `queue:${gnId}:${date}`;

const redisAvailable = async () => {
  if (!redis) return false;
  try {
    await redis.ping();
    return true;
  } catch {
    return false;
  }
};

// Join virtual queue
exports.joinQueue = async (req, res) => {
  try {
    if (!(await redisAvailable())) {
      return res.status(503).json({
        success: false,
        message: "Queue service unavailable - Redis not running",
      });
    }

    const { appointmentId } = req.body;
    const appointment = await Appointment.findById(appointmentId).populate(
      "gnId citizenId"
    );

    if (!appointment) {
      return res
        .status(404)
        .json({ success: false, message: "Appointment not found" });
    }

    const dateKey = appointment.appointmentDate.toISOString().split("T")[0];
    const queueKey = QUEUE_KEY(appointment.gnId._id, dateKey);

    const score = Date.now();
    await redis.zadd(queueKey, score, appointmentId.toString());
    await redis.expire(queueKey, 86400);

    const position = await redis.zrank(queueKey, appointmentId.toString());
    const queueLength = await redis.zcard(queueKey);

    await Appointment.findByIdAndUpdate(appointmentId, {
      queuePosition: position + 1,
      queueEnteredAt: new Date(),
    });

    req.io
      .to(`citizen_${appointment.citizenId._id}`)
      .emit("queue:position_updated", {
        appointmentId,
        position: position + 1,
        total: queueLength,
        message: `${position} people ahead of you`,
      });

    res.json({
      success: true,
      data: {
        position: position + 1,
        total: queueLength,
        estimatedWaitMinutes: position * 15,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Get current queue status for a GN
exports.getQueueStatus = async (req, res) => {
  try {
    if (!(await redisAvailable())) {
      return res.status(503).json({ success: false, message: "Queue service unavailable" });
    }
    const { gnId, date } = req.params;
    const queueKey = QUEUE_KEY(gnId, date);
    const queueItems = await redis.zrange(queueKey, 0, -1);
    res.json({
      success: true,
      data: { total: queueItems.length, queue: queueItems },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GN: Call next in queue
exports.callNext = async (req, res) => {
  try {
    if (!(await redisAvailable())) {
      return res.status(503).json({ success: false, message: "Queue service unavailable" });
    }
    const { gnId, date } = req.body;
    const queueKey = QUEUE_KEY(gnId, date);

    const served = await redis.zpopmin(queueKey);
    if (!served || served.length === 0) {
      return res.json({ success: true, message: "Queue is empty" });
    }

    const remaining = await redis.zrange(queueKey, 0, -1);
    for (let i = 0; i < remaining.length; i++) {
      const appt = await Appointment.findByIdAndUpdate(
        remaining[i],
        { queuePosition: i + 1 },
        { new: true }
      ).populate("citizenId");

      if (appt) {
        req.io
          .to(`citizen_${appt.citizenId._id}`)
          .emit("queue:position_updated", {
            appointmentId: remaining[i],
            position: i + 1,
            total: remaining.length,
            message:
              i === 0
                ? "It's your turn! Please proceed to the office."
                : `${i} people ahead of you`,
          });
      }
    }

    res.json({
      success: true,
      data: { servedAppointmentId: served[0], remainingCount: remaining.length },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Get my queue position
exports.getMyPosition = async (req, res) => {
  try {
    if (!(await redisAvailable())) {
      return res.status(503).json({ success: false, message: "Queue service unavailable" });
    }
    const { appointmentId } = req.params;
    const appointment = await Appointment.findById(appointmentId).populate("gnId");
    const dateKey = appointment.appointmentDate.toISOString().split("T")[0];
    const queueKey = QUEUE_KEY(appointment.gnId._id, dateKey);
    const position = await redis.zrank(queueKey, appointmentId.toString());
    const total = await redis.zcard(queueKey);

    if (position === null) {
      return res.json({ success: true, data: { inQueue: false } });
    }

    res.json({
      success: true,
      data: { inQueue: true, position: position + 1, total, estimatedWaitMinutes: position * 15 },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
