const GN = require("../models/GN.model");
const Citizen = require("../models/Citizen.model");
const User = require("../models/User.model");
const speakeasy = require("speakeasy");
const { computeWorkload } = require("../utils/workload");

// Get all GN divisions for registration and citizen lookup
exports.getAll = async (req, res) => {
  try {
    const gns = await GN.find()
      .select("_id name divisionName divisionId gnCode phone")
      .sort({ divisionName: 1 })
      .lean();

    res.json({ success: true, data: gns });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Get GN dashboard info
exports.getDashboard = async (req, res) => {
  try {
    const gn = await GN.findOne({ userId: req.user._id });
    if (!gn) {
      return res.status(404).json({ success: false, message: "GN not found" });
    }
    const workload = await computeWorkload(gn._id);
    res.json({ success: true, data: { ...gn.toObject(), workload } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Feature 2: officer's own workload band (also included in getDashboard,
// exposed standalone since Feature 4's slot scoring needs it per-GN too)
exports.getWorkload = async (req, res) => {
  try {
    const gn = await GN.findOne({ userId: req.user._id });
    if (!gn) {
      return res.status(404).json({ success: false, message: "GN profile not found" });
    }
    const workload = await computeWorkload(gn._id);
    res.json({ success: true, data: workload });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const DUTY_DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const DUTY_TYPES = ["office", "field", "leave", "meeting"];

// Feature 2: officer views own weekly duty schedule
exports.getDutySchedule = async (req, res) => {
  try {
    const gn = await GN.findOne({ userId: req.user._id }).select("dutySchedule");
    if (!gn) {
      return res.status(404).json({ success: false, message: "GN profile not found" });
    }
    res.json({ success: true, data: gn.dutySchedule });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Feature 2: officer sets/replaces own weekly duty schedule
exports.updateDutySchedule = async (req, res) => {
  try {
    const { dutySchedule } = req.body; // array of {day, start, end, type}
    if (!Array.isArray(dutySchedule)) {
      return res.status(400).json({ success: false, message: "dutySchedule must be an array" });
    }
    for (const slot of dutySchedule) {
      if (
        !DUTY_DAYS.includes(slot.day) ||
        !slot.start ||
        !slot.end ||
        (slot.type && !DUTY_TYPES.includes(slot.type))
      ) {
        return res.status(400).json({ success: false, message: "Invalid duty schedule entry" });
      }
    }

    const gn = await GN.findOneAndUpdate(
      { userId: req.user._id },
      { dutySchedule },
      { new: true, runValidators: true }
    );
    if (!gn) {
      return res.status(404).json({ success: false, message: "GN profile not found" });
    }
    res.json({ success: true, data: gn.dutySchedule });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Feature 1: Toggle GN availability status
exports.toggleStatus = async (req, res) => {
  try {
    const { status } = req.body; // "available" | "away" | "offline"

    const gn = await GN.findOneAndUpdate(
      { userId: req.user._id },
      { status, lastStatusChange: new Date() },
      { new: true }
    );

    if (!gn) {
      return res.status(404).json({ success: false, message: "GN not found" });
    }

    // Emit real-time update to all citizens in division
    const statusMessage =
      status === "away"
        ? "Officer is away on field duty"
        : status === "available"
        ? "Officer is now available"
        : "Officer is offline";

    req.io.to(`division_${gn.divisionId}`).emit("gn:status_updated", {
      gnId: gn._id,
      status,
      message: statusMessage,
      timestamp: new Date(),
    });

    res.json({
      success: true,
      message: `Status updated to ${status}`,
      data: { status, lastStatusChange: gn.lastStatusChange },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Get all citizens in GN's division
exports.getCitizens = async (req, res) => {
  try {
    const gn = await GN.findOne({ userId: req.user._id });
    if (!gn) {
      return res.status(404).json({ success: false, message: "GN not found" });
    }
    const citizens = await Citizen.find({ gnId: gn._id }).populate(
      "userId",
      "email"
    );
    res.json({ success: true, data: citizens });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Feature 4: Setup MFA for GN (TOTP)
exports.setupMFA = async (req, res) => {
  try {
    const secret = speakeasy.generateSecret({
      name: `GN System (${req.user.email})`,
    });

    await User.findByIdAndUpdate(req.user._id, {
      mfaSecret: secret.base32,
    });

    res.json({
      success: true,
      data: {
        secret: secret.base32,
        otpauthUrl: secret.otpauth_url,
        qrCodeUrl: `https://api.qrserver.com/v1/create-qr-code/?data=${encodeURIComponent(
          secret.otpauth_url
        )}&size=200x200`,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Feature 4: Enable MFA after verifying first OTP
exports.enableMFA = async (req, res) => {
  try {
    const { otp } = req.body;
    const user = await User.findById(req.user._id);

    if (!user || !user.mfaSecret) {
      return res.status(400).json({
        success: false,
        message: "MFA setup has not been started. Call setup first.",
      });
    }

    const isValid = speakeasy.totp.verify({
      secret: user.mfaSecret,
      encoding: "base32",
      token: otp,
      window: 1,
    });

    if (!isValid) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid OTP. MFA not enabled." });
    }

    await User.findByIdAndUpdate(req.user._id, { mfaEnabled: true });

    res.json({ success: true, message: "MFA enabled successfully" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// User Management: officer views their own profile (name, contact, division,
// account status). gnCode/divisionId/divisionName are admin-controlled and
// intentionally not editable here.
exports.getProfile = async (req, res) => {
  try {
    const gn = await GN.findOne({ userId: req.user._id }).populate("userId", "email isActive createdAt");
    if (!gn) {
      return res.status(404).json({ success: false, message: "GN profile not found" });
    }
    res.json({ success: true, data: gn });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// User Management: officer updates their own editable profile fields.
exports.updateProfile = async (req, res) => {
  try {
    const { name, phone } = req.body;
    const gn = await GN.findOneAndUpdate(
      { userId: req.user._id },
      { ...(name && { name }), ...(phone !== undefined && { phone }) },
      { new: true }
    );
    if (!gn) {
      return res.status(404).json({ success: false, message: "GN profile not found" });
    }
    res.json({ success: true, data: gn });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Get current GN status (public - for citizens to check)
exports.getPublicStatus = async (req, res) => {
  try {
    const { gnId } = req.params;
    const gn = await GN.findById(gnId).select(
      "name divisionName status lastStatusChange"
    );

    if (!gn) {
      return res.status(404).json({ success: false, message: "GN not found" });
    }

    res.json({ success: true, data: gn });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
