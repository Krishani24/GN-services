const Broadcast = require("../models/Broadcast.model");
const GN = require("../models/GN.model");
const Citizen = require("../models/Citizen.model");

// GN: Send a broadcast to all citizens in division
exports.sendBroadcast = async (req, res) => {
  try {
    const { title, message, type, expiresAt } = req.body;

    const gn = await GN.findOne({ userId: req.user._id });
    if (!gn) {
      return res.status(404).json({ success: false, message: "GN not found" });
    }

    // Count recipients
    const recipientCount = await Citizen.countDocuments({
      divisionId: gn.divisionId,
    });

    const broadcast = await Broadcast.create({
      gnId: gn._id,
      divisionId: gn.divisionId,
      title,
      message,
      type: type || "general",
      recipientCount,
      expiresAt: expiresAt ? new Date(expiresAt) : null,
    });

    // Real-time push to all citizens in division via Socket.io
    req.io.to(`division_${gn.divisionId}`).emit("broadcast:new", {
      id: broadcast._id,
      title,
      message,
      type: broadcast.type,
      gnName: gn.name,
      divisionName: gn.divisionName,
      timestamp: broadcast.createdAt,
    });

    res.status(201).json({
      success: true,
      message: `Broadcast sent to ${recipientCount} citizens`,
      data: broadcast,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Citizen: Get broadcasts for their division
exports.getMyBroadcasts = async (req, res) => {
  try {
    const citizen = await Citizen.findOne({ userId: req.user._id });
    if (!citizen) {
      return res.status(404).json({ success: false, message: "Citizen profile not found" });
    }

    // Resolve division from the citizen's actual assigned GN officer (see
    // note in registerCitizen / socketManager) rather than trusting the
    // citizen's own stored divisionId, which can be stale for accounts
    // registered before that field was corrected.
    let divisionId = citizen.divisionId;
    const gn = await GN.findById(citizen.gnId).select("divisionId");
    if (gn?.divisionId) divisionId = gn.divisionId;

    const broadcasts = await Broadcast.find({
      divisionId,
      $or: [
        { expiresAt: null },
        { expiresAt: { $gt: new Date() } },
      ],
    })
      .populate("gnId", "name divisionName")
      .sort("-createdAt")
      .limit(50);

    res.json({ success: true, data: broadcasts });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Mark broadcast as read
exports.markAsRead = async (req, res) => {
  try {
    const { broadcastId } = req.params;
    const citizen = await Citizen.findOne({ userId: req.user._id });
    if (!citizen) {
      return res.status(404).json({ success: false, message: "Citizen profile not found" });
    }

    await Broadcast.findByIdAndUpdate(broadcastId, {
      $addToSet: { readBy: citizen._id },
    });

    res.json({ success: true, message: "Marked as read" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GN: Get broadcast history
exports.getBroadcastHistory = async (req, res) => {
  try {
    const gn = await GN.findOne({ userId: req.user._id });
    if (!gn) {
      return res.status(404).json({ success: false, message: "GN profile not found" });
    }
    const broadcasts = await Broadcast.find({ gnId: gn._id }).sort(
      "-createdAt"
    );
    res.json({ success: true, data: broadcasts });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
