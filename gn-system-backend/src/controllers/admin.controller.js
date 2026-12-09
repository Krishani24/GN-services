const User = require("../models/User.model");
const Citizen = require("../models/Citizen.model");
const GN = require("../models/GN.model");
const GNDivision = require("../models/GNDivision.model");
const Resident = require("../models/Resident.model");
const Appointment = require("../models/Appointment.model");
const Document = require("../models/Document.model");
const AuditLog = require("../models/AuditLog.model");
const Broadcast = require("../models/Broadcast.model");
const ServiceRequest = require("../models/ServiceRequest.model");
const Notification = require("../models/Notification.model");
const InAppNotification = require("../models/InAppNotification.model");
const { sendNotificationEmail } = require("../utils/email");
const { logAudit } = require("../utils/auditLog");
const { computeAnalytics } = require("../utils/analytics");
const mongoose = require("mongoose");

// Build a live division summary from real data instead of a hardcoded list,
// so it reflects whatever officers/citizens actually exist in the DB.
const computeDivisions = async () => {
  const [officerCounts, citizenCounts] = await Promise.all([
    GN.aggregate([
      { $match: { archivedAt: null } },
      { $group: { _id: "$divisionId", name: { $first: "$divisionName" }, officers: { $sum: 1 } } },
    ]),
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

const countActiveOfficers = async () => {
  const activeGnUsers = await User.find({ role: "gn", isActive: true }).select("_id").lean();
  if (!activeGnUsers.length) return 0;
  const linkedUserIds = await GN.distinct("userId", {
    archivedAt: null,
    userId: { $in: activeGnUsers.map((user) => user._id) },
  });
  return linkedUserIds.length;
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
      countActiveOfficers(),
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
    const officers = await GN.find({ archivedAt: null })
      .populate("userId", "email isActive role")
      .sort("-createdAt")
      .lean();
    const officerIds = officers.map((officer) => officer._id);
    const legacyDivisionIds = officers.map((officer) => officer.gnDivisionId).filter(Boolean);
    const [currentDivisions, legacyDivisions] = await Promise.all([
      GNDivision.find({ assignedOfficerId: { $in: officerIds } })
        .select("_id divisionCode divisionName assignedOfficerId")
        .lean(),
      GNDivision.find({ _id: { $in: legacyDivisionIds } })
        .select("_id divisionCode divisionName")
        .lean(),
    ]);
    const currentByOfficer = new Map(currentDivisions.map((division) => [String(division.assignedOfficerId), division]));
    const legacyById = new Map(legacyDivisions.map((division) => [String(division._id), division]));
    res.json({
      success: true,
      data: officers.map((officer) => ({
        ...officer,
        gnDivisionId: currentByOfficer.get(String(officer._id)) || null,
        legacyDivisionId: legacyById.get(String(officer.gnDivisionId)) || null,
      })),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getDivisionAssignments = async (req, res) => {
  try {
    const search = String(req.query.search || "").trim();
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 100);
    const filter = search
      ? {
          $or: [
            { divisionName: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } },
            { divisionCode: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } },
          ],
        }
      : {};
    const [divisions, total, officers] = await Promise.all([
      GNDivision.find(filter)
        .select("_id divisionCode divisionName dsDivision district province assignedOfficerId")
        .populate({
          path: "assignedOfficerId",
          select: "name gnCode archivedAt userId",
          populate: { path: "userId", select: "isActive email role" },
        })
        .sort({ divisionName: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      GNDivision.countDocuments(filter),
      GN.find({ archivedAt: null })
        .populate("userId", "isActive email role")
        .sort({ name: 1 })
        .lean(),
    ]);
    const divisionsWithLegacyCandidates = divisions.map((division) => ({
      ...division,
      legacyCandidates: division.assignedOfficerId
        ? []
        : officers
            .filter((officer) => String(officer.gnDivisionId || "") === String(division._id) && officer.userId?.role === "gn" && officer.userId?.isActive === true)
            .map((officer) => ({
              _id: officer._id,
              name: officer.name,
              gnCode: officer.gnCode,
              email: officer.userId?.email,
            })),
    }));
    res.json({
      success: true,
      data: { divisions: divisionsWithLegacyCandidates, officers },
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getDistrictOverview = async (req, res) => {
  try {
    const requestedDistrict = typeof req.query.district === "string" ? req.query.district.trim() : "";
    const selectedDistrict = requestedDistrict && requestedDistrict !== "All Districts" ? requestedDistrict : "";
    const mappedDistrictFilter = { district: { $exists: true, $ne: null, $nin: [""], $regex: "\\S" } };
    if (req.query.summaryOnly === "true" && !selectedDistrict) {
      const [mappedDivisions, unmappedDivisionCount] = await Promise.all([
        GNDivision.find(mappedDistrictFilter).select("district centerLat centerLon").lean(),
        GNDivision.countDocuments({
          $or: [{ district: { $exists: false } }, { district: null }, { district: { $regex: "^\\s*$" } }],
        }),
      ]);
      const districtCounts = new Map();
      for (const division of mappedDivisions) {
        const current = districtCounts.get(division.district) || { district: division.district, totalDivisions: 0, divisionsWithCentroids: 0 };
        current.totalDivisions += 1;
        if (typeof division.centerLat === "number" && typeof division.centerLon === "number") current.divisionsWithCentroids += 1;
        districtCounts.set(division.district, current);
      }
      const districtSummaries = [...districtCounts.values()].sort((left, right) => left.district.localeCompare(right.district));
      return res.json({
        success: true,
        data: {
          selectedDistrict: "All Districts",
          districts: districtSummaries.map((item) => item.district),
          districtSummaries,
          divisions: [],
          summary: {
            totalDivisions: mappedDivisions.length,
            divisionsWithCentroids: districtSummaries.reduce((sum, item) => sum + item.divisionsWithCentroids, 0),
            unmappedDivisionCount,
          },
        },
      });
    }
    const [districtsRaw, divisions, unmappedDivisionCount] = await Promise.all([
      GNDivision.distinct("district", mappedDistrictFilter),
      GNDivision.find(selectedDistrict ? { district: selectedDistrict } : mappedDistrictFilter)
        .select("_id divisionCode divisionName dsDivision district province centerLat centerLon assignedOfficerId")
        .populate({
          path: "assignedOfficerId",
          select: "name gnCode archivedAt userId",
          populate: { path: "userId", select: "role isActive" },
        })
        .sort({ district: 1, divisionName: 1 })
        .lean(),
      GNDivision.countDocuments({
        $or: [{ district: { $exists: false } }, { district: null }, { district: { $regex: "^\\s*$" } }],
      }),
    ]);
    const divisionIds = divisions.map((division) => division._id);
    const citizenCounts = divisionIds.length
      ? await Citizen.aggregate([
          { $match: { gnDivisionId: { $in: divisionIds } } },
          { $group: { _id: "$gnDivisionId", count: { $sum: 1 } } },
        ])
      : [];
    const citizensByDivision = new Map(citizenCounts.map((entry) => [String(entry._id), entry.count]));
    const mappedDistricts = [...new Set(districtsRaw.filter((district) => typeof district === "string" && district.trim()))]
      .sort((left, right) => left.localeCompare(right));
    const resultDivisions = divisions.map((division) => {
      const assignedOfficer = division.assignedOfficerId;
      const activeOfficer = assignedOfficer?.userId?.role === "gn"
        && assignedOfficer.userId.isActive === true
        && !assignedOfficer.archivedAt;
      return {
        _id: division._id,
        divisionCode: division.divisionCode,
        divisionName: division.divisionName,
        dsDivision: division.dsDivision || null,
        district: division.district,
        province: division.province || null,
        centerLat: typeof division.centerLat === "number" ? division.centerLat : null,
        centerLon: typeof division.centerLon === "number" ? division.centerLon : null,
        activeOfficer: Boolean(activeOfficer),
        officerName: activeOfficer ? assignedOfficer.name : null,
        citizens: citizensByDivision.get(String(division._id)) || 0,
      };
    });

    res.json({
      success: true,
      data: {
        selectedDistrict: selectedDistrict || "All Districts",
        districts: mappedDistricts,
        divisions: resultDivisions,
        summary: {
          totalDivisions: resultDivisions.length,
          divisionsWithCentroids: resultDivisions.filter((division) => division.centerLat != null && division.centerLon != null).length,
          activeOfficers: resultDivisions.filter((division) => division.activeOfficer).length,
          citizens: resultDivisions.reduce((sum, division) => sum + division.citizens, 0),
          unmappedDivisionCount,
        },
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.assignDivisionOfficer = async (req, res) => {
  try {
    const { divisionId } = req.params;
    const { officerId } = req.body || {};
    if (Object.keys(req.body || {}).some((key) => key !== "officerId")) {
      return res.status(400).json({ success: false, message: "Only officerId may be provided" });
    }
    if (typeof divisionId !== "string" || !mongoose.Types.ObjectId.isValid(divisionId)) {
      return res.status(400).json({ success: false, message: "A valid GN division ID is required" });
    }
    if (typeof officerId !== "string" || !mongoose.Types.ObjectId.isValid(officerId)) {
      return res.status(400).json({ success: false, message: "An officerId is required" });
    }

    const division = await GNDivision.findById(divisionId);
    if (!division) return res.status(404).json({ success: false, message: "GN division not found" });
    const officer = await GN.findOne({ _id: officerId, archivedAt: null })
      .populate("userId", "isActive role");
    if (!officer || officer.userId?.role !== "gn" || officer.userId.isActive !== true) {
      return res.status(404).json({ success: false, message: "Active GN officer not found" });
    }
    if (division.assignedOfficerId && String(division.assignedOfficerId) === String(officer._id)) {
      return res.json({
        success: true,
        message: "This officer is already assigned to the division",
        data: { divisionId: division._id, officerId: officer._id },
      });
    }

    const assignedElsewhere = await GNDivision.findOne({
      _id: { $ne: division._id },
      assignedOfficerId: officer._id,
    }).select("divisionName divisionCode");
    if (assignedElsewhere) {
      return res.status(409).json({
        success: false,
        message: `This officer is already assigned to ${assignedElsewhere.divisionName} (${assignedElsewhere.divisionCode})`,
      });
    }

    if (officer.gnDivisionId && String(officer.gnDivisionId) !== String(division._id)) {
      const linkedDivision = await GNDivision.findById(officer.gnDivisionId).select("divisionName divisionCode");
      if (linkedDivision) {
        return res.status(409).json({
          success: false,
          message: `This officer is still linked to ${linkedDivision.divisionName} (${linkedDivision.divisionCode}). Resolve that division assignment first.`,
        });
      }
    }

    const linkedOfficers = await GN.find({ gnDivisionId: division._id }).select("_id").lean();
    const previousOfficerIds = new Set(linkedOfficers.map((item) => String(item._id)));
    if (division.assignedOfficerId) previousOfficerIds.add(String(division.assignedOfficerId));
    previousOfficerIds.delete(String(officer._id));
    const previousIds = [...previousOfficerIds];
    const previousOfficers = previousIds.length
      ? await GN.find({ _id: { $in: previousIds } }).select("userId").lean()
      : [];
    const previousUserIds = [...new Set(previousOfficers.map((previous) => String(previous.userId)))];

    const residentFilter = {
      $or: [
        { gnDivisionId: division._id },
        ...(previousIds.length ? [{ gnId: { $in: previousIds } }] : []),
      ],
    };
    const residentsToMove = await Resident.find(residentFilter).select("normalizedNic").lean();
    const seenResidentNics = new Set();
    for (const resident of residentsToMove) {
      if (seenResidentNics.has(resident.normalizedNic)) {
        return res.status(409).json({
          success: false,
          message: "This division has duplicate resident NIC entries. Resolve them before replacing the officer.",
        });
      }
      seenResidentNics.add(resident.normalizedNic);
    }

    const previousAssignedOfficerId = division.assignedOfficerId || null;
    const assignmentResult = await GNDivision.updateOne(
      { _id: division._id, assignedOfficerId: previousAssignedOfficerId },
      { $set: { assignedOfficerId: officer._id } }
    );
    if (assignmentResult.modifiedCount !== 1) {
      return res.status(409).json({
        success: false,
        message: "This division assignment changed while you were saving. Refresh the table and try again.",
      });
    }

    // Only reconcile records tied by a stable GNDivision reference or an
    // officer explicitly linked to this exact GNDivision. Never infer from
    // the legacy divisionId string, which can represent a broader area.
    await Promise.all([
      GN.updateMany(
        { gnDivisionId: division._id, _id: { $ne: officer._id } },
        { $unset: { gnDivisionId: "" } }
      ),
      GN.findByIdAndUpdate(officer._id, {
        gnDivisionId: division._id,
        divisionId: division.divisionCode,
        divisionName: division.divisionName,
      }),
      previousUserIds.length
        ? User.updateMany({ _id: { $in: previousUserIds } }, { $set: { isActive: false, refreshToken: null } })
        : Promise.resolve(),
      Citizen.updateMany(
        {
          $or: [
            { gnDivisionId: division._id },
            ...(previousIds.length ? [{ gnId: { $in: previousIds } }] : []),
          ],
        },
        { $set: { gnDivisionId: division._id, gnId: officer._id, divisionId: division.divisionCode } }
      ),
      Resident.updateMany(residentFilter, { $set: { gnDivisionId: division._id, gnId: officer._id } }),
    ]);

    logAudit(req, {
      action: "gn_division.officer_assigned",
      targetType: "GNDivision",
      targetId: division._id,
      description: `Admin assigned ${officer.name} (${officer.gnCode}) to ${division.divisionName} (${division.divisionCode})`,
      metadata: { officerId: officer._id, previousOfficerIds: previousIds },
    });

    res.json({
      success: true,
      message: "GN officer assignment saved",
      data: { divisionId: division._id, officerId: officer._id },
    });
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

// Admin Reporting View: read-only aggregates over Document data only —
// safe to run alongside concurrent edits to document.controller.js since
// this never writes to the Document collection.
exports.getReportsSummary = async (req, res) => {
  try {
    const DAYS = 30;
    const now = new Date();
    const todayUTC = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const since = new Date(todayUTC);
    since.setUTCDate(since.getUTCDate() - (DAYS - 1));

    const [byServiceType, byStatusRaw, timeSeriesRaw] = await Promise.all([
      Document.aggregate([
        { $group: { _id: "$documentType", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Document.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      Document.aggregate([
        { $match: { createdAt: { $gte: since } } },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "UTC" } },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const STATUS_ORDER = ["draft", "submitted", "under_review", "approved", "rejected"];
    const statusMap = new Map(byStatusRaw.map((s) => [s._id, s.count]));
    const timeSeriesMap = new Map(timeSeriesRaw.map((d) => [d._id, d.count]));

    const timeSeries = [];
    for (let i = 0; i < DAYS; i++) {
      const d = new Date(since);
      d.setUTCDate(d.getUTCDate() + i);
      const key = d.toISOString().slice(0, 10);
      timeSeries.push({ date: key, count: timeSeriesMap.get(key) || 0 });
    }

    res.json({
      success: true,
      data: {
        byServiceType: byServiceType.map((s) => ({ documentType: s._id, count: s.count })),
        byStatus: STATUS_ORDER.map((status) => ({ status, count: statusMap.get(status) || 0 })),
        timeSeries,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Administrative Features: paginated, filterable audit trail.
exports.getAuditLogs = async (req, res) => {
  try {
    const { page = 1, limit = 25, action, actorRole, actor, startDate, endDate } = req.query;
    const filter = {};
    if (action) filter.action = action;
    if (actorRole) filter.actorRole = actorRole;
    if (actor) filter.actor = actor;
    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = new Date(startDate);
      if (endDate) filter.createdAt.$lte = new Date(endDate);
    }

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
  let createdUser;
  let createdOfficer;
  try {
    const allowedFields = new Set(["name", "email", "password", "gnDivisionId"]);
    if (Object.keys(req.body || {}).some((key) => !allowedFields.has(key))) {
      return res.status(400).json({ success: false, message: "Only name, email, password and gnDivisionId are accepted" });
    }
    const { name, email, password, gnDivisionId } = req.body || {};

    if (![name, email, password, gnDivisionId].every((value) => typeof value === "string" && value.trim())) {
      return res.status(400).json({
        success: false,
        message: "name, email, password and gnDivisionId are required",
      });
    }
    if (password.length < 8) {
      return res.status(400).json({ success: false, message: "Password must be at least 8 characters" });
    }
    if (!mongoose.Types.ObjectId.isValid(gnDivisionId)) {
      return res.status(400).json({ success: false, message: "A valid GN division must be selected" });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(400).json({ success: false, message: "Email already registered" });
    }

    const division = await GNDivision.findById(gnDivisionId).populate({
      path: "assignedOfficerId",
      select: "name gnCode userId archivedAt",
      populate: { path: "userId", select: "email isActive" },
    });
    if (!division) return res.status(404).json({ success: false, message: "GN division not found" });
    const legacyCandidates = await GN.find({ gnDivisionId: division._id, archivedAt: null })
      .populate("userId", "email isActive role")
      .lean();
    const currentOfficer = division.assignedOfficerId;
    if (currentOfficer || legacyCandidates.some((candidate) => candidate.userId?.role === "gn" && candidate.userId?.isActive === true)) {
      const currentName = currentOfficer?.name || legacyCandidates
        .filter((candidate) => candidate.userId?.role === "gn" && candidate.userId?.isActive === true)
        .map((candidate) => candidate.name)
        .join(", ");
      return res.status(409).json({
        success: false,
        message: `This division already has an officer assignment${currentName ? ` (${currentName})` : ""}. Use the division assignment controls to explicitly replace or remove it first.`,
        currentOfficer: currentOfficer
          ? { id: currentOfficer._id, name: currentOfficer.name, email: currentOfficer.userId?.email, isActive: currentOfficer.userId?.role === "gn" && currentOfficer.userId?.isActive === true }
          : null,
        legacyOfficerCandidates: legacyCandidates.map((candidate) => ({ id: candidate._id, name: candidate.name, email: candidate.userId?.email, isActive: candidate.userId?.role === "gn" && candidate.userId?.isActive === true })),
      });
    }

    const gnCode = `${division.divisionCode}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    createdUser = await User.create({ email: normalizedEmail, password, role: "gn", isVerified: true });
    createdOfficer = await GN.create({
      userId: createdUser._id,
      name: name.trim(),
      gnCode,
      divisionId: division.divisionCode,
      divisionName: division.divisionName,
      gnDivisionId: division._id,
    });

    const assignmentResult = await GNDivision.updateOne(
      { _id: division._id, assignedOfficerId: null },
      { $set: { assignedOfficerId: createdOfficer._id } }
    );
    if (assignmentResult.modifiedCount !== 1) {
      const error = new Error("This division was assigned to another officer while the account was being created. No officer account was kept.");
      error.statusCode = 409;
      throw error;
    }

    sendNotificationEmail({
      toEmail: normalizedEmail,
      toName: name.trim(),
      subject: "Your GN Smart Services Officer Account Has Been Created",
      message:
        `Hi ${name.trim()},\n\nAn administrator has created a GN Officer account for you.\n\n` +
        `Email: ${normalizedEmail}\nTemporary password: ${password}\nDivision: ${division.divisionName} (${division.divisionCode})\nGN Code: ${gnCode}\n\n` +
        `Please log in and change your password immediately, and set up MFA before signing documents.`,
      type: "officer_account_created",
      recipientUser: createdUser._id,
    });

    logAudit(req, {
      action: "officer.created",
      targetType: "GN",
      targetId: createdOfficer._id,
      description: `Admin created officer account for ${name.trim()} (${normalizedEmail}) in ${division.divisionName}`,
      metadata: { gnCode, gnDivisionId: division._id },
    });

    res.status(201).json({
      success: true,
      message: "Officer account created",
      data: { officer: createdOfficer, user: { id: createdUser._id, email: createdUser.email } },
    });
  } catch (err) {
    if (createdOfficer) await GN.deleteOne({ _id: createdOfficer._id }).catch(() => {});
    if (createdUser) await User.deleteOne({ _id: createdUser._id }).catch(() => {});
    res.status(err.statusCode || (err.code === 11000 ? 409 : 500)).json({ success: false, message: err.message });
  }
};

const releaseOfficerAssignment = async (officer) => {
  const divisions = await GNDivision.find({
    $or: [
      { assignedOfficerId: officer._id },
      ...(officer.gnDivisionId ? [{ _id: officer.gnDivisionId }] : []),
    ],
  }).select("_id").lean();
  const divisionIds = divisions.map((division) => division._id);

  if (divisionIds.length) {
    await GNDivision.updateMany(
      { _id: { $in: divisionIds }, assignedOfficerId: officer._id },
      { $set: { assignedOfficerId: null } }
    );
  }

  await GN.updateOne(
    { _id: officer._id },
    { $unset: { gnDivisionId: "", divisionId: "", divisionName: "" } }
  );
  await Citizen.updateMany({ gnId: officer._id }, { $set: { gnId: null } });
  return divisionIds;
};

exports.updateOfficerStatus = async (req, res) => {
  try {
    const { officerId } = req.params;
    const { isActive } = req.body;
    if (typeof isActive !== "boolean") {
      return res.status(400).json({ success: false, message: "isActive must be a boolean" });
    }
    const officer = await GN.findOne({ _id: officerId, archivedAt: null }).populate("userId", "email isActive");
    if (!officer) return res.status(404).json({ success: false, message: "Officer not found" });

    await User.findByIdAndUpdate(officer.userId._id, {
      isActive,
      ...(!isActive && { refreshToken: null }),
    });
    if (!isActive) await releaseOfficerAssignment(officer);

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

exports.deleteOfficer = async (req, res) => {
  try {
    const officer = await GN.findById(req.params.officerId).populate("userId", "role isActive");
    if (!officer) return res.status(404).json({ success: false, message: "Officer not found" });

    const userId = officer.userId?._id;
    const ownsGnAccount = officer.userId?.role === "gn";
    const assignedDivision = await GNDivision.findOne({
      $or: [
        { assignedOfficerId: officer._id },
        ...(officer.gnDivisionId ? [{ _id: officer.gnDivisionId }] : []),
      ],
    }).select("_id divisionName divisionCode");

    const [citizens, appointments, documents, auditActor, auditTarget, auditUserTarget, broadcasts, serviceRequests, residents, notifications, inAppNotifications] = await Promise.all([
      Citizen.countDocuments({ gnId: officer._id }),
      Appointment.countDocuments({ $or: [{ gnId: officer._id }, { qrScannedBy: officer._id }, { signedBy: officer._id }] }),
      Document.countDocuments({ gnId: officer._id }),
      userId ? AuditLog.countDocuments({ actor: userId }) : 0,
      AuditLog.countDocuments({ targetId: officer._id }),
      userId ? AuditLog.countDocuments({ targetId: userId }) : 0,
      Broadcast.countDocuments({ gnId: officer._id }),
      ServiceRequest.countDocuments({ assignedOfficerId: officer._id }),
      Resident.countDocuments({ gnId: officer._id }),
      userId ? Notification.countDocuments({ recipientUser: userId }) : 0,
      userId ? InAppNotification.countDocuments({ recipientId: userId }) : 0,
    ]);
    const dependencySummary = {
      citizens,
      appointments,
      documents,
      auditHistory: auditActor + auditTarget + auditUserTarget,
      broadcasts,
      serviceRequests,
      residents,
      notifications: notifications + inAppNotifications,
    };
    const hasDependents = Object.values(dependencySummary).some((count) => count > 0);
    await releaseOfficerAssignment(officer);
    let permanentlyDeleted = false;
    if (hasDependents) {
      await GN.updateOne({ _id: officer._id }, { $set: { archivedAt: new Date() } });
      if (ownsGnAccount) await User.findByIdAndUpdate(userId, { isActive: false, refreshToken: null });
    } else {
      const officerSnapshot = officer.toObject();
      officerSnapshot.userId = officer.userId?._id || officerSnapshot.userId;
      const deletedOfficer = await GN.deleteOne({ _id: officer._id });
      if (deletedOfficer.deletedCount !== 1) {
        return res.status(409).json({ success: false, message: "Officer profile changed during removal. Refresh and try again." });
      }

      if (ownsGnAccount) {
        try {
          const deletedUser = await User.deleteOne({ _id: userId, role: "gn" });
          if (deletedUser.deletedCount !== 1) throw new Error("The linked GN account could not be deleted.");
        } catch (_deleteError) {
          await GN.create(officerSnapshot);
          if (assignedDivision) {
            await GNDivision.updateOne(
              { _id: assignedDivision._id, assignedOfficerId: null },
              { $set: { assignedOfficerId: officer._id } }
            );
          }
          return res.status(500).json({ success: false, message: "The GN account could not be deleted; the officer profile was restored." });
        }
      }
      permanentlyDeleted = true;
    }

    logAudit(req, {
      action: permanentlyDeleted ? "officer.deleted_permanently" : "officer.removed_from_division",
      targetType: "GN",
      targetId: officer._id,
      description: `Admin removed ${officer.name} (${officer.gnCode})${assignedDivision ? ` from ${assignedDivision.divisionName} (${assignedDivision.divisionCode})` : ""}`,
      metadata: { permanentlyDeleted, dependencySummary },
    });

    res.json({
      success: true,
      message: permanentlyDeleted
        ? "Officer profile and its GN account, if present, were permanently removed; no dependent records were found."
        : "Officer was archived and its GN login deactivated. Historical records were preserved.",
      data: { permanentlyDeleted, deactivated: !permanentlyDeleted, dependencySummary },
    });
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

    const officer = await GN.findOneAndUpdate(
      { _id: officerId, archivedAt: null },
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
