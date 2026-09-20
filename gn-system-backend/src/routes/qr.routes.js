const express = require("express");
const router = express.Router();
const { generateQR, scanQR } = require("../controllers/qr.controller");
const { protect, authorize } = require("../middlewares/auth.middleware");

router.use(protect);
router.get("/generate/:appointmentId", authorize("citizen"), generateQR);
router.post("/scan", authorize("gn"), scanQR);

module.exports = router;
