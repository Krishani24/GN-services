// ─── middlewares/rateLimiter.middleware.js ───────────────────────────────────
// Brute-force protection for authentication endpoints (login, OTP request at
// registration, OTP verification). The global limiter in server.js is sized
// for normal API traffic (100 req / 15 min per IP) and would let an attacker
// run thousands of password/OTP guesses against a single account before it
// ever kicks in. This limiter is scoped to auth endpoints only and keys on
// IP + account identifier, so one IP can't lock out every account (that's a
// DoS on legitimate users) and distributed attempts against one account from
// many IPs still each get their own small budget — correct for a brute-force
// guard, where the attacker is constrained by endpoint + credential, not just
// source IP.
const rateLimit = require("express-rate-limit");

const windowMs = Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000; // 15 min
const max = Number(process.env.AUTH_RATE_LIMIT_MAX) || 5; // attempts per IP+account per window

// Identify the "account" side of the key from whatever the request actually
// carries: email for /login and /register/citizen, tempToken for
// /verify-otp (the OTP challenge, not a reusable identity, but it's unique
// per login/registration attempt so repeated guesses against the same
// challenge still share one budget).
const accountIdentifier = (req) => {
  const { email, tempToken } = req.body || {};
  return String(email || tempToken || "").trim().toLowerCase();
};

const authLimiter = rateLimit({
  windowMs,
  max,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `${req.ip}:${accountIdentifier(req)}`,
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      message: "Too many attempts. Please try again later.",
    });
  },
});

module.exports = { authLimiter };
