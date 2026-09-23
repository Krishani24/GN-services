const User = require("../models/User.model");
const Citizen = require("../models/Citizen.model");
const GN = require("../models/GN.model");
const Appointment = require("../models/Appointment.model");
const Document = require("../models/Document.model");
const AuditLog = require("../models/AuditLog.model");
const { sendNotificationEmail } = require("../utils/email");
const { logAudit } = require("../utils/auditLog");
const { computeAnalytics } = require("../utils/analytics");

// Build a live division summary from real data instead of a hardcoded list,
// so it reflects whatever officers/citizens actually exist in the DB.
const computeDivisions = async () => {
  const [officerCounts, citizenCounts] = await Promise.all([
    GN.aggregate([{ $group: { _id: "$divisionId", name: { $first: "$divisionName" }, officers: { $sum: 1 } } }]),
    Citizen.aggregate([{ $group: { _id: "$divisionId", citizens: { $sum: 1 } } }]),
  ]);

  const citizenMap = new Map(citizenCounts.map((c) => [c._id, c.citizens]));

  return officerCounts
    .map((o) => {
      const citizens = citizenMap.get(o._id) || 0;
      const status = citizens > 150 ? "warning" : citizens > 75 ? "stable" : "healthy";
      return { id: o._id, name: o.name, officers: o.officers, citizens, status };
    })
    .sort((a, b) => b.citizens - a.citizens);
};

const SERVICES = [
  { key: "residence", label: "Certificate of Residence", fee: "LKR 250" },
  { key: "character", label: "Character Certificate", fee: "LKR 300" },
  { key: "income", label: "Income Certificate", fee: "LKR 200" },
  { key: "land", label: "Land Ownership Confirmation", fee: "LKR 300" },
];

const DOCUMENT_TYPES = [
  { key: "birth_certificate", label: "Birth Certificate" },
  { key: "character_certificate", label: "Character Certificate" },
  { key: "income_certificate", label: "Income Certificate" },
  { key: "residence_certificate", label: "Residence Certificate" },
];

exports.getAdminOverview = async (req, res) => {
  try {
    const [citizens, officers, appointments, documents, pendingDocuments, pendingAppointments] = await Promise.all([
      Citizen.countDocuments(),
      GN.countDocuments(),
      Appointment.countDocuments(),
      Document.countDocuments(),
      Document.countDocuments({ status: { $in: ["submitted", "under_review"] } }),
      Appointment.countDocuments({ status: { $in: ["pending", "confirmed"] } }),
    ]);

    const recentAppointments = await Appointment.find()
      .populate("citizenId", "fullName")
      .populate("gnId", "name divisionName")
      .sort("-createdAt")
      .limit(8);

    const recentDocuments = await Document.find()
      .populate("citizenId", "fullName")
      .sort("-createdAt")
      .limit(8);

    const divisions = await computeDivisions();

    res.json({
      success: true,
      data: {
        stats: {
          citizens,
          officers,
          appointments,
          documents,
          pendingDocuments,
          pendingAppointments,
        },
        divisions,
        services: SERVICES,
        documentTypes: DOCUMENT_TYPES,
        recentAppointments,
        recentDocuments,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getCitizens = async (req, res) => {
  try {
    const citizens = await Citizen.find()
      .populate("userId", "email isActive")
      .populate("gnId", "name divisionName")
      .sort("-createdAt");
    res.json({ success: true, data: citizens });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getOfficers = async (req, res) => {
  try {
    const officers = await GN.find()
      .populate("userId", "email isActive")
      .sort("-createdAt");
    res.json({ success: true, data: officers });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getDivisions = async (req, res) => {
  try {
    const divisions = await computeDivisions();
    res.json({ success: true, data: divisions });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getServices = async (req, res) => {
  res.json({ success: true, data: SERVICES });
};

exports.getReports = async (req, res) => {
  try {
    const [approvedDocs, rejectedDocs, completedAppts, divisions, completedApptDocs] = await Promise.all([
      Document.countDocuments({ status: "approved" }),
      Document.countDocuments({ status: "rejected" }),
      Appointment.countDocuments({ status: "completed" }),
      computeDivisions(),
      // Real average turnaround: time between an appointment being created
      // and being marked completed (updatedAt at the point status flips to
      // "completed" — there's no dedicated completedAt field, but updatedAt
      // is accurate for a document that only transitions once).
      Appointment.find({ status: "completed" }).select("createdAt updatedAt").lean(),
    ]);

    let averageProcessingDays = 0;
    if (completedApptDocs.length) {
      const totalMs = completedApptDocs.reduce(
        (sum, a) => sum + (new Date(a.updatedAt) - new Date(a.createdAt)),
        0
      );
      averageProcessingDays = Math.round((totalMs / completedApptDocs.length / (1000 * 60 * 60 * 24)) * 10) / 10;
    }

    res.json({
      success: true,
      data: {
        approvalRate: Math.round((approvedDocs / Math.max(1, approvedDocs + rejectedDocs)) * 100),
        completedAppointments: completedAppts,
        averageProcessingDays,
        activeDivisions: divisions.length,
        approvedDocuments: approvedDocs,
        rejectedDocuments: rejectedDocs,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Feature 5: Analytics Dashboard — real-DB aggregates only.
exports.getAnalytics = async (req, res) => {
  try {
    const data = await computeAnalytics();
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Administrative Features: paginated, filterable audit trail.
exports.getAuditLogs = async (req, res) => {
  try {
    const { page = 1, limit = 25, action, actorRole } = req.query;
    const filter = {};
    if (action) filter.action = action;
    if (actorRole) filter.actorRole = actorRole;

    const [logs, total] = await Promise.all([
      AuditLog.find(filter)
        .sort("-createdAt")
        .skip((Number(page) - 1) * Number(limit))
        .limit(Number(limit)),
      AuditLog.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: logs,
      pagination: { page: Number(page), limit: Number(limit), total, pages: Math.ceil(total / Number(limit)) },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateCitizenStatus = async (req, res) => {
  try {
    const { citizenId } = req.params;
    const { isActive } = req.body;
    const citizen = await Citizen.findById(citizenId).populate("userId", "email");
    if (!citizen) return res.status(404).json({ success: false, message: "Citizen not found" });

    await User.findByIdAndUpdate(citizen.userId._id, { isActive });

    sendNotificationEmail({
      toEmail: citizen.userId.email,
      toName: citizen.fullName,
      subject: `Your Account Has Been ${isActive ? "Reactivated" : "Suspended"}`,
      message: isActive
        ? "Your GN Smart Services account has been reactivated. You can log in as usual."
        : "Your GN Smart Services account has been suspended by an administrator. Contact your Divisional Secretariat for details.",
      type: "account_status_changed",
      recipientUser: citizen.userId._id,
    });

    logAudit(req, {
      action: "citizen.status_updated",
      targetType: "User",
      targetId: citizen.userId._id,
      description: `Admin ${isActive ? "reactivated" : "suspended"} citizen ${citizen.fullName}`,
      metadata: { isActive },
    });

    res.json({ success: true, message: "Citizen status updated" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Admin-provisioned officer accounts. GN Officers must never self-register
// through the public citizen form — only an existing Admin can create one.
exports.createOfficer = async (req, res) => {
  try {
    const { name, email, password, phone, gnCode, divisionId, divisionName } = req.body;

    if (!name || !email || !password || !gnCode || !divisionId || !divisionName) {
      return res.status(400).json({
        success: false,
        message: "name, email, password, gnCode, divisionId and divisionName are required",
      });
    }
    if (password.length < 8) {
      return res.status(400).json({ success: false, message: "Password must be at least 8 characters" });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ success: false, message: "Email already registered" });
    }
    const existingGn = await GN.findOne({ gnCode });
    if (existingGn) {
      return res.status(400).json({ success: false, message: "GN code already in use" });
    }

    const user = await User.create({ email, password, role: "gn", isVerified: true });
    const officer = await GN.create({
      userId: user._id,
      name,
      gnCode,
      divisionId,
      divisionName,
      phone,
    });

    sendNotificationEmail({
      toEmail: email,
      toName: name,
      subject: "Your GN Smart Services Officer Account Has Been Created",
      message:
        `Hi ${name},\n\nAn administrator has created a GN Officer account for you.\n\n` +
        `Email: ${email}\nTemporary password: ${password}\nDivision: ${divisionName} (${gnCode})\n\n` +
        `Please log in and change your password immediately, and set up MFA before signing documents.`,
      type: "officer_account_created",
      recipientUser: user._id,
    });

    logAudit(req, {
      action: "officer.created",
      targetType: "GN",
      targetId: officer._id,
      description: `Admin created officer account for ${name} (${email}) — ${divisionName}`,
      metadata: { gnCode, divisionId, divisionName },
    });

    res.status(201).json({
      success: true,
      message: "Officer account created",
      data: { officer, user: { id: user._id, email: user.email } },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateOfficerStatus = async (req, res) => {
  try {
    const { officerId } = req.params;
    const { isActive } = req.body;
    const officer = await GN.findById(officerId).populate("userId", "email");
    if (!officer) return res.status(404).json({ success: false, message: "Officer not found" });

    await User.findByIdAndUpdate(officer.userId._id, { isActive });

    sendNotificationEmail({
      toEmail: officer.userId.email,
      toName: officer.name,
      subject: `Your Officer Account Has Been ${isActive ? "Reactivated" : "Suspended"}`,
      message: isActive
        ? "Your GN Officer account has been reactivated. You can log in as usual."
        : "Your GN Officer account has been suspended by an administrator.",
      type: "account_status_changed",
      recipientUser: officer.userId._id,
    });

    logAudit(req, {
      action: "officer.status_updated",
      targetType: "User",
      targetId: officer.userId._id,
      description: `Admin ${isActive ? "reactivated" : "suspended"} officer ${officer.name}`,
      metadata: { isActive },
    });

    res.json({ success: true, message: "Officer status updated" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const DUTY_DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const DUTY_TYPES = ["office", "field", "leave", "meeting"];

// Feature 2: admin sets/replaces any officer's weekly duty schedule
exports.updateOfficerDutySchedule = async (req, res) => {
  try {
    const { officerId } = req.params;
    const { dutySchedule } = req.body; // array of {day, start, end, type}
    if (!Array.isArray(dutySchedule)) {
      return res.status(400).json({ success: false, message: "dutySchedule must be an array" });
    }
    for (const slot of dutySchedule) {
      if (
        !DUTY_DAYS.includes(slot.day) ||
        !slot.start ||
        !slot.end ||
        (slot.type && !DUTY_TYPES.includes(slot.type))
      ) {
        return res.status(400).json({ success: false, message: "Invalid duty schedule entry" });
      }
    }

    const officer = await GN.findByIdAndUpdate(
      officerId,
      { dutySchedule },
      { new: true, runValidators: true }
    );
    if (!officer) return res.status(404).json({ success: false, message: "Officer not found" });

    logAudit(req, {
      action: "officer.duty_schedule_updated",
      targetType: "GN",
      targetId: officer._id,
      description: `Admin updated duty schedule for officer ${officer.name}`,
      metadata: { dutySchedule },
    });

    res.json({ success: true, data: officer.dutySchedule });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
