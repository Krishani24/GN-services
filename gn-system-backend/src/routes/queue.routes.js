const express = require("express");
const router = express.Router();
const {
  joinQueue,
  getQueueStatus,
  callNext,
  getMyPosition,
} = require("../controllers/queue.controller");
const { protect, authorize } = require("../middlewares/auth.middleware");

router.use(protect);
router.post("/join", authorize("citizen"), joinQueue);
router.get("/position/:appointmentId", authorize("citizen"), getMyPosition);
router.get("/status/:gnId/:date", getQueueStatus);
router.post("/next", authorize("gn"), callNext);

module.exports = router;
