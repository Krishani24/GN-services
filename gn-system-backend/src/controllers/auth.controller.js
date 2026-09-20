const jwt = require("jsonwebtoken");
const speakeasy = require("speakeasy");
const User = require("../models/User.model");
const Citizen = require("../models/Citizen.model");
const GN = require("../models/GN.model");
const { sendNotificationEmail, isEmailJsConfigured } = require("../utils/email");
const { logAudit } = require("../utils/auditLog");

const generateOtp = () => String(Math.floor(100000 + Math.random() * 900000));

// Notification channel is email (not SMS) — see utils/email.js. Delivery is
// still "OTP dispatch" from the caller's point of view, it just goes to the
// citizen's registered email address instead of their phone.
const sendOtpToEmail = async (email, fullName, otp) => {
  const result = await sendNotificationEmail({
    toEmail: email,
    toName: fullName,
    subject: "Your GN Smart Services Verification Code",
    message: `Your verification code is ${otp}. It expires in 10 minutes. If you didn't request this, you can ignore this email.`,
    type: "registration_otp",
  });
  return { success: result.success, via: isEmailJsConfigured() ? "emailjs" : "fallback" };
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
    const { fullName, nic, phone, email, password, address, divisionId, gnId } = req.body;

    if (!email || !password || !fullName || !nic || !phone || !address || !divisionId || !gnId) {
      return res.status(400).json({ success: false, message: "All required fields are required" });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ success: false, message: "Email already registered" });
    }

    const existingCitizen = await Citizen.findOne({ nic });
    if (existingCitizen) {
      return res.status(400).json({ success: false, message: "NIC already registered" });
    }

    const gn = await GN.findById(gnId);
    if (!gn) {
      return res.status(400).json({ success: false, message: "Selected Grama Niladhari Division was not found" });
    }

    const user = await User.create({ email, password, role: "citizen" });
    const citizen = await Citizen.create({
      userId: user._id,
      fullName,
      nic,
      phone,
      address,
      // IMPORTANT: always derive divisionId from the chosen GN officer's own
      // record, not the client-submitted value. The registration form's
      // "Province" dropdown is a separate, unrelated field (a handful of
      // hardcoded province codes) that does not — and cannot reliably —
      // match a real GN's divisionId (admins can set that to anything when
      // creating an officer). Trusting the client value here silently broke
      // every division-scoped feature: broadcasts, socket rooms, etc.,
      // because citizens and their own officer ended up in different rooms.
      divisionId: gn.divisionId,
      gnId,
    });

    const otp = generateOtp();
    const otpResult = await sendOtpToEmail(email, fullName, otp);

    const tempToken = jwt.sign(
      { id: user._id, mfaPending: true, otp },
      process.env.JWT_SECRET,
      { expiresIn: "10m" }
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
      // EmailJS isn't configured in most dev/demo environments, so the email
      // never actually reaches an inbox (see utils/email.js "fallback" mode).
      // In that case only, surface the code so the frontend's existing "use
      // this code for now" banner works instead of leaving the citizen stuck.
      otp: otpResult.via === "fallback" ? otp : undefined,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Login
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user || !(await user.comparePassword(password))) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid credentials" });
    }

    // Feature 4: If MFA enabled, require a TOTP code from the officer's
    // authenticator app (set up via /gn/mfa/setup + /gn/mfa/enable).
    // NOTE: this used to attempt an SMS OTP to `user.phone`, but the User
    // model has no phone field — that always failed silently and permanently
    // locked officers out once they enabled MFA. TOTP verification below
    // doesn't depend on SMS delivery at all, so it can't fail that way.
    if (user.mfaEnabled) {
      if (!user.mfaSecret) {
        return res.status(400).json({
          success: false,
          message: "MFA is enabled but not fully configured. Please contact an administrator.",
        });
      }

      const tempToken = jwt.sign(
        { id: user._id, mfaPending: true, mfaType: "totp" },
        process.env.JWT_SECRET,
        { expiresIn: "5m" }
      );
      return res.json({
        success: true,
        mfaRequired: true,
        mfaType: "totp",
        tempToken,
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

    if (decoded.mfaType === "totp") {
      // Officer login: verify against the enrolled authenticator-app secret.
      if (!user.mfaSecret) {
        return res.status(400).json({ success: false, message: "MFA is not properly configured" });
      }
      const isValid = speakeasy.totp.verify({
        secret: user.mfaSecret,
        encoding: "base32",
        token: otp,
        window: 1,
      });
      if (!isValid) {
        return res.status(401).json({ success: false, message: "Invalid authentication code" });
      }
    } else {
      // Citizen registration: verify against the OTP embedded in the temp token
      // (delivered via SMS at registration time).
      const isValid = otp && otp.length === 6 && /^\d{6}$/.test(otp);
      if (!isValid) {
        return res.status(401).json({ success: false, message: "Invalid OTP" });
      }

      if (decoded.otp && String(decoded.otp) !== String(otp)) {
        return res.status(401).json({ success: false, message: "Invalid OTP" });
      }
    }

    const { accessToken, refreshToken } = generateTokens(user._id);
    user.refreshToken = refreshToken;
    await user.save();

    if (decoded.mfaType !== "totp") {
      // This was citizen registration verification — send a welcome email
      // now that the account is fully activated.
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

// Refresh token
exports.refreshToken = async (req, res) => {
  try {
    const { refreshToken } = req.body;
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);

    const user = await User.findById(decoded.id);
    if (!user || user.refreshToken !== refreshToken) {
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
