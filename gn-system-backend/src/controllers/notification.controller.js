const InAppNotification = require("../models/InAppNotification.model");

// Feature 4: list the current user's in-app notifications, newest first.
exports.getMyNotifications = async (req, res) => {
  try {
    const notifications = await InAppNotification.find({ recipientId: req.user._id })
      .sort("-createdAt")
      .limit(100);
    res.json({ success: true, data: notifications });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Feature 4: mark one of the current user's notifications as read.
exports.markAsRead = async (req, res) => {
  try {
    const { id } = req.params;
    const notification = await InAppNotification.findById(id);
    if (!notification) {
      return res.status(404).json({ success: false, message: "Notification not found" });
    }
    if (String(notification.recipientId) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: "Not authorized to access this notification" });
    }
    notification.read = true;
    await notification.save();
    res.json({ success: true, data: notification });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
