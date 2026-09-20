const express = require("express");
const router = express.Router();
const { protect, authorize } = require("../middlewares/auth.middleware");
const Citizen = require("../models/Citizen.model");

router.use(protect, authorize("citizen"));

router.get("/profile", async (req, res) => {
  try {
    const citizen = await Citizen.findOne({ userId: req.user._id }).populate(
      "gnId",
      "name divisionName status phone"
    );
    res.json({ success: true, data: citizen });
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
