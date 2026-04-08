const express = require("express");
const router = express.Router();
const {
  sendBroadcast,
  getMyBroadcasts,
  markAsRead,
  getBroadcastHistory,
} = require("../controllers/broadcast.controller");
const { protect, authorize } = require("../middlewares/auth.middleware");

router.use(protect);
router.post("/", authorize("gn"), sendBroadcast);
router.get("/mine", authorize("citizen"), getMyBroadcasts);
router.patch("/:broadcastId/read", authorize("citizen"), markAsRead);
router.get("/history", authorize("gn"), getBroadcastHistory);

module.exports = router;
