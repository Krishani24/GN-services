const express = require("express");
const router = express.Router();
const { protect, authorize } = require("../middlewares/auth.middleware");
const Citizen = require("../models/Citizen.model");
const GNDivision = require("../models/GNDivision.model");
const { logAudit } = require("../utils/auditLog");

router.use(protect, authorize("citizen"));

router.get("/profile", async (req, res) => {
  try {
    const citizen = await Citizen.findOne({ userId: req.user._id })
      .populate("gnId", "name divisionName status phone gnDivisionId")
      .populate({
        path: "gnDivisionId",
        select: "divisionCode divisionName assignedOfficerId",
        populate: {
          path: "assignedOfficerId",
          select: "name divisionName status phone archivedAt userId",
          populate: { path: "userId", select: "isActive" },
        },
      });

    let assignedDivision = citizen?.gnDivisionId || null;
    if (!assignedDivision && citizen?.gnId?.gnDivisionId) {
      assignedDivision = await GNDivision.findById(citizen.gnId.gnDivisionId)
        .select("divisionCode divisionName assignedOfficerId")
        .populate({
          path: "assignedOfficerId",
          select: "name divisionName status phone archivedAt userId",
          populate: { path: "userId", select: "isActive" },
        });
    }
    const currentOfficer = assignedDivision?.assignedOfficerId;
    const profile = citizen
      ? {
          ...citizen.toObject(),
          gnDivisionId: assignedDivision,
          gnId: currentOfficer && !currentOfficer.archivedAt && currentOfficer.userId?.isActive !== false
            ? currentOfficer
            : null,
        }
      : null;

    logAudit(req, {
      action: "citizen.profile_viewed",
      targetType: "Citizen",
      targetId: citizen?._id,
      description: `${req.user.email} looked up their own registration/profile record`,
    });

    res.json({ success: true, data: profile });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.patch("/profile", async (req, res) => {
  try {
    const { phone, address, notificationPreferences } = req.body;
    const citizen = await Citizen.findOneAndUpdate(
      { userId: req.user._id },
      { phone, address, notificationPreferences },
      { new: true }
    );
    res.json({ success: true, data: citizen });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
