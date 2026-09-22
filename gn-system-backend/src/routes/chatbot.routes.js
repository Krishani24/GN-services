const express = require("express");
const router = express.Router();
const { sendMessage } = require("../controllers/chatbot.controller");
const { protect, authorize } = require("../middlewares/auth.middleware");

router.use(protect, authorize("citizen"));
router.post("/message", sendMessage);

module.exports = router;
