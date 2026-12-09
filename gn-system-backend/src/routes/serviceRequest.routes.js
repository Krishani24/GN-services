const express = require("express");
const router = express.Router();
const {
  createRequest,
  getMyRequests,
  getDivisionRequests,
  getRequestById,
  updateStatus,
} = require("../controllers/serviceRequest.controller");
const { protect, authorize } = require("../middlewares/auth.middleware");

router.use(protect);

router.post("/", authorize("citizen"), createRequest);
router.get("/mine", authorize("citizen"), getMyRequests);
router.get("/", authorize("gn"), getDivisionRequests);
router.get("/:id", authorize("citizen", "gn"), getRequestById);
router.patch("/:id/status", authorize("gn"), updateStatus);

module.exports = router;
