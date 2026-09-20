// ─── routes/auth.routes.js ───────────────────────────────────────────────────
const express = require("express");
const router = express.Router();
const {
  registerCitizen,
  login,
  verifyOTP,
  refreshToken,
  logout,
  getMe,
  changePassword,
} = require("../controllers/auth.controller");
const { protect } = require("../middlewares/auth.middleware");

router.post("/register/citizen", registerCitizen);
router.post("/login", login);
router.post("/verify-otp", verifyOTP);
router.post("/refresh", refreshToken);
router.post("/logout", protect, logout);
router.get("/me", protect, getMe);
router.patch("/change-password", protect, changePassword);

module.exports = router;
