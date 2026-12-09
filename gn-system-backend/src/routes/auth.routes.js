// ─── routes/auth.routes.js ───────────────────────────────────────────────────
const express = require("express");
const router = express.Router();
const {
  registerCitizen,
  login,
  verifyOTP,
  resendOtp,
  refreshToken,
  logout,
  getMe,
  changePassword,
} = require("../controllers/auth.controller");
const { protect } = require("../middlewares/auth.middleware");
const { authLimiter } = require("../middlewares/rateLimiter.middleware");

router.post("/register/citizen", authLimiter, registerCitizen);
router.post("/login", authLimiter, login);
router.post("/verify-otp", authLimiter, verifyOTP);
router.post("/resend-otp", authLimiter, resendOtp);
router.post("/refresh", refreshToken);
router.post("/logout", protect, logout);
router.get("/me", protect, getMe);
router.patch("/change-password", protect, changePassword);

module.exports = router;
