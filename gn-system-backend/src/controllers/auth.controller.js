const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("../models/User.model");
const Citizen = require("../models/Citizen.model");
const GNDivision = require("../models/GNDivision.model");
const { sendNotificationEmail, isEmailJsConfigured } = require("../utils/email");
const { logAudit } = require("../utils/auditLog");

const generateOtp = () => String(Math.floor(100000 + Math.random() * 900000));

// The OTP itself must never travel inside the JWT: a JWT's payload is just
// base64 (readable by anyone holding the token, signature or not), so
// embedding the plaintext code there would let whoever receives tempToken
// decode it and skip the email delivery step entirely — defeating the point
// of a second factor. Instead we hash it and keep it server-side, the same
// way a password is handled, and only a user id + "pending" flag ride in
// the token.
const setPendingOtp = async (user, otp) => {
  user.otpHash = await bcrypt.hash(otp, 10);
  user.otpExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
  await user.save();
};

// Notification channel is email (not SMS) — see utils/email.js. Delivery is
// still "OTP dispatch" from the caller's point of view, it just goes to the
// citizen's registered email address instead of their phone.
const sendOtpToEmail = async (email, fullName, otp) => {
  const result = await sendNotificationEmail({
    toEmail: email,
    toName: fullName,
    subject: "Your GN Smart Services Verification Code",
    message: `Your verification code is ${otp}. It expires in 15 minutes. If you didn't request this, you can ignore this email.`,
    passcode: otp,
    time: new Date(Date.now() + 15 * 60 * 1000).toLocaleTimeString('en-LK', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Colombo', timeZoneName: 'short' }),
    type: "registration_otp",
  });
  return { success: result.success };
};

const generateTokens = (userId) => {
  const accessToken = jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: "15m",
  });
  const refreshToken = jwt.sign(
    { id: userId },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: "7d" }
  );
  return { accessToken, refreshToken };
};

// Register citizen
exports.registerCitizen = async (req, res) => {
  try {
    const { fullName, nic, phone, email, password, address, gnDivisionId } = req.body;

    if (!email || !password || !fullName || !nic || !phone || !address || !gnDivisionId) {
      return res.status(400).json({ success: false, message: "All required fields are required" });
    }

    if (typeof phone !== "string" || !/^[0-9]{10}$/.test(phone)) {
      return res.status(400).json({ success: false, message: "Mobile number must contain exactly 10 digits (0-9)" });
    }

    // Catches the easy mistake of typing an email into the adjacent Name
    // field on the signup form (seen in production data) before it ever
    // reaches the DB and shows up as someone's "name" everywhere.
    if (fullName.includes("@")) {
      return res.status(400).json({
        success: false,
        message: "Full name cannot contain '@' — please enter your name, not an email address.",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(gnDivisionId)) {
      return res.status(400).json({ success: false, message: "Selected GN division ID is invalid" });
    }

    if (!isEmailJsConfigured()) {
      return res.status(503).json({ success: false, message: "Email verification is unavailable. Please contact the administrator." });
    }

    const existingUser = await User.findOne({ email: email?.trim().toLowerCase() });
    if (existingUser) {
      return res.status(400).json({ success: false, message: "Email already registered" });
    }

    const normalizedNic = nic.trim().toUpperCase();
    const existingCitizen = await Citizen.findOne({
      $expr: { $eq: [{ $toUpper: { $trim: { input: "$nic" } } }, normalizedNic] },
    });
    if (existingCitizen) {
      return res.status(400).json({ success: false, message: "NIC already registered" });
    }

    const division = await GNDivision.findById(gnDivisionId).populate({
      path: "assignedOfficerId",
      select: "name gnCode divisionId divisionName archivedAt userId",
      populate: { path: "userId", select: "isActive" },
    });
    if (!division) {
      return res.status(400).json({ success: false, message: "Selected Grama Niladhari Division was not found" });
    }

    const gn = division.assignedOfficerId;
    const assignedGn = gn && !gn.archivedAt && gn.userId?.isActive !== false ? gn : null;

    const user = await User.create({ email, password, role: "citizen" });
    const citizen = await Citizen.create({
      userId: user._id,
      fullName: fullName.trim(),
      nic: normalizedNic,
      phone,
      address,
      gnDivisionId: division._id,
      divisionId: division.divisionCode,
      gnId: assignedGn?._id,
    });

    const otp = generateOtp();
    await setPendingOtp(user, otp);
    const otpResult = await sendOtpToEmail(email, fullName, otp);

    const tempToken = jwt.sign(
      { id: user._id, mfaPending: true, mfaType: "registration" },
      process.env.JWT_SECRET,
      { expiresIn: "15m" }
    );

    logAudit(req, {
      action: "user.registered",
      targetType: "User",
      targetId: user._id,
      description: `Citizen ${fullName} (${email}) registered`,
      metadata: { nic, divisionId: citizen.divisionId },
    });

    res.status(201).json({
      success: true,
      mfaRequired: true,
      tempToken,
      role: user.role,
      user: { id: user._id, email: user.email, role: user.role },
      citizen: { id: citizen._id, fullName: citizen.fullName },
      phone,
      otpSent: otpResult.success,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Login
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    // The User schema lowercases `email` on save, but Mongoose does not
    // normalize query filters — a login typed with different casing than
    // registration (autocapitalize, autofill, etc.) would silently fail to
    // match a stored, already-lowercased email and return "Invalid
    // credentials" even with the correct password.
    const user = await User.findOne({ email: email?.trim().toLowerCase() });
    if (!user || !(await user.comparePassword(password))) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid credentials" });
    }

    if (user.role === "gn" && !user.isActive) {
      return res.status(403).json({ success: false, message: "This GN officer account is inactive. Contact an administrator." });
    }

    // registerCitizen creates the User row up front and only emails the OTP
    // afterwards, so the account exists (and the password already matches)
    // before email ownership is ever confirmed. Without this check, anyone
    // could register with someone else's address, skip /verify-otp, and log
    // in directly — the OTP step would be pure theater.
    if (user.role === "citizen" && !user.isVerified) {
      return res.status(403).json({
        success: false,
        message: "Please verify your email before logging in. Check your inbox for the verification code.",
      });
    }

    const { accessToken, refreshToken } = generateTokens(user._id);
    user.refreshToken = refreshToken;
    await user.save();

    logAudit(req, {
      action: "user.login",
      targetType: "User",
      targetId: user._id,
      description: `${user.role} (${user.email}) logged in`,
    });

    res.json({ 
      success: true,
      accessToken,
      refreshToken,
      role: user.role,
      user: { id: user._id, email: user.email, role: user.role }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Feature 4: Verify OTP for MFA
exports.verifyOTP = async (req, res) => {
  try {
    const { tempToken, otp } = req.body;

    if (!tempToken) {
      return res.status(400).json({ success: false, message: "Missing verification token" });
    }

    let decoded;
    try {
      decoded = jwt.verify(tempToken, process.env.JWT_SECRET);
    } catch {
      return res.status(400).json({ success: false, message: "Invalid or expired verification token" });
    }

    if (!decoded.mfaPending) {
      return res.status(400).json({ success: false, message: "Invalid token" });
    }

    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }
    if (user.role === "gn" && !user.isActive) {
      return res.status(403).json({ success: false, message: "This GN officer account is inactive. Contact an administrator." });
    }

    // Email OTP is used only to activate a citizen account after registration.
    // Old officer/admin challenge tokens must not grant a login session.
    if (decoded.mfaType !== "registration" || user.role !== "citizen") {
      return res.status(403).json({ success: false, message: "OTP verification is only available for citizen registration" });
    }

    const isWellFormed = otp && /^\d{6}$/.test(otp);
    if (!isWellFormed || !user.otpHash || !user.otpExpiresAt) {
      return res.status(401).json({ success: false, message: "Invalid OTP" });
    }
    if (user.otpExpiresAt.getTime() < Date.now()) {
      return res.status(401).json({ success: false, message: "OTP has expired. Please request a new one." });
    }
    if (!(await bcrypt.compare(otp, user.otpHash))) {
      return res.status(401).json({ success: false, message: "Invalid OTP" });
    }

    user.otpHash = undefined;
    user.otpExpiresAt = undefined;
    user.isVerified = true;

    const { accessToken, refreshToken } = generateTokens(user._id);
    user.refreshToken = refreshToken;
    await user.save();

    if (decoded.mfaType === "registration") {
      // Send the welcome email after citizen registration is verified.
      const citizen = await Citizen.findOne({ userId: user._id });
      sendNotificationEmail({
        toEmail: user.email,
        toName: citizen?.fullName,
        subject: "Welcome to GN Smart Services",
        message:
          `Hi ${citizen?.fullName || ""},\n\nYour account has been verified and is ready to use. ` +
          `You can now book appointments and submit document requests with your Grama Niladhari Division.`,
        type: "registration_welcome",
        recipientUser: user._id,
      });
    }

    logAudit(req, {
      action: "user.verified",
      targetType: "User",
      targetId: user._id,
      description: `${user.email} completed verification and logged in`,
    });

    res.json({
      success: true,
      accessToken,
      refreshToken,
      role: user.role,
      user: { id: user._id, email: user.email, role: user.role },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Resend verification OTP. Needed because login() now rejects unverified
// citizens outright (see login()'s isVerified check), but registerCitizen's
// tempToken expires after 15 minutes and re-POSTing /register/citizen is
// blocked by the "Email already registered" check — without this endpoint
// an account that missed its original code (email delayed, page closed,
// timer ran out) had no way to ever become verified again.
exports.resendOtp = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, message: "Email is required" });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user || user.role !== "citizen") {
      return res.status(404).json({ success: false, message: "No pending verification found for this email" });
    }

    if (user.isVerified) {
      return res.status(400).json({ success: false, message: "This account is already verified. Please log in." });
    }

    if (!isEmailJsConfigured()) {
      return res.status(503).json({ success: false, message: "Email verification is unavailable. Please contact the administrator." });
    }

    const citizen = await Citizen.findOne({ userId: user._id });

    const otp = generateOtp();
    await setPendingOtp(user, otp);
    const otpResult = await sendOtpToEmail(email, citizen?.fullName || "", otp);

    if (!otpResult.success) {
      return res.status(502).json({ success: false, message: "Verification email could not be sent. Please try again later." });
    }

    const tempToken = jwt.sign(
      { id: user._id, mfaPending: true, mfaType: "registration" },
      process.env.JWT_SECRET,
      { expiresIn: "15m" }
    );

    res.json({
      success: true,
      mfaRequired: true,
      tempToken,
      otpSent: otpResult.success,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Refresh token
exports.refreshToken = async (req, res) => {
  try {
    const { refreshToken } = req.body;
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);

    const user = await User.findById(decoded.id);
    if (!user || !user.isActive || user.refreshToken !== refreshToken) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid refresh token" });
    }

    const tokens = generateTokens(user._id);
    user.refreshToken = tokens.refreshToken;
    await user.save();

    res.json({ success: true, ...tokens });
  } catch (err) {
    res.status(401).json({ success: false, message: "Refresh token expired" });
  }
};

// Get the currently authenticated user's basic account info (any role).
// Role-specific profile detail (citizen fullName/NIC/etc, or GN name/
// division) lives on /citizen/profile and /gn/profile respectively.
exports.getMe = async (req, res) => {
  try {
    res.json({
      success: true,
      data: {
        id: req.user._id,
        email: req.user.email,
        role: req.user.role,
        isVerified: req.user.isVerified,
        mfaEnabled: req.user.mfaEnabled,
        createdAt: req.user.createdAt,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Change password for any authenticated role (citizen, gn, or admin).
exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: "Current and new password are required" });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ success: false, message: "New password must be at least 8 characters" });
    }

    const user = await User.findById(req.user._id);
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: "Current password is incorrect" });
    }

    user.password = newPassword; // pre-save hook hashes it
    user.refreshToken = null; // force re-login on other sessions
    await user.save();

    logAudit(req, {
      action: "user.password_changed",
      targetType: "User",
      targetId: user._id,
      description: `${user.email} changed their password`,
    });

    sendNotificationEmail({
      toEmail: user.email,
      subject: "Your GN Smart Services Password Was Changed",
      message: "This is a confirmation that your account password was just changed. If you didn't do this, please contact an administrator immediately.",
      type: "account_status_changed",
      recipientUser: user._id,
    });

    res.json({ success: true, message: "Password changed successfully. Please log in again." });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Logout
exports.logout = async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.user._id, { refreshToken: null });
    res.json({ success: true, message: "Logged out successfully" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
