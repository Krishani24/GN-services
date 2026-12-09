const ServiceRequest = require("../models/ServiceRequest.model");
const Citizen = require("../models/Citizen.model");
const GN = require("../models/GN.model");
const GNDivision = require("../models/GNDivision.model");
const { logAudit } = require("../utils/auditLog");

const STATUS_VALUES = ["submitted", "under_review", "approved", "rejected"];
// Statuses an officer may move a request into via PATCH /:id/status.
// "submitted" is set only at creation, never a target of a status update.
const OFFICER_SETTABLE_STATUSES = ["under_review", "approved", "rejected"];

const hasCurrentOfficer = async (divisionId) => {
  if (!divisionId) return false;
  const division = await GNDivision.findById(divisionId).populate({
    path: "assignedOfficerId",
    select: "archivedAt userId",
    populate: { path: "userId", select: "isActive" },
  });
  return Boolean(
    division?.assignedOfficerId &&
    !division.assignedOfficerId.archivedAt &&
    division.assignedOfficerId.userId?.isActive !== false
  );
};

// Citizen: create a service request, scoped to their own division.
exports.createRequest = async (req, res) => {
  try {
    const { requestType, description } = req.body;
    if (!requestType || !requestType.trim() || !description || !description.trim()) {
      return res.status(400).json({
        success: false,
        message: "requestType and description are required",
      });
    }
    if (!ServiceRequest.REQUEST_TYPES.includes(requestType.trim())) {
      return res.status(400).json({
        success: false,
        message: `requestType must be one of: ${ServiceRequest.REQUEST_TYPES.join(", ")}`,
      });
    }

    const citizen = await Citizen.findOne({ userId: req.user._id });
    if (!citizen) {
      return res.status(404).json({ success: false, message: "Citizen profile not found" });
    }

    const division = await GNDivision.findById(citizen.gnDivisionId).populate({
      path: "assignedOfficerId",
      select: "archivedAt userId",
      populate: { path: "userId", select: "isActive" },
    });
    const activeOfficer = division?.assignedOfficerId &&
      !division.assignedOfficerId.archivedAt &&
      division.assignedOfficerId.userId?.isActive !== false
      ? division.assignedOfficerId
      : null;

    const request = await ServiceRequest.create({
      citizenId: citizen._id,
      gnDivisionId: citizen.gnDivisionId,
      ...(activeOfficer && { assignedOfficerId: activeOfficer._id }),
      requestType: requestType.trim(),
      description: description.trim(),
    });

    logAudit(req, {
      action: "servicerequest.created",
      targetType: "ServiceRequest",
      targetId: request._id,
      description: `Citizen ${citizen.fullName} created a ${request.requestType} service request`,
      metadata: { gnDivisionId: request.gnDivisionId },
    });

    const routingStatus = activeOfficer ? "officer_assigned" : "awaiting_officer";
    res.status(201).json({
      success: true,
      message: routingStatus === "awaiting_officer"
        ? "Your request is saved for your GN division and will be available to its officer once one is assigned."
        : "Your request was routed to your GN division.",
      data: { ...request.toObject(), routingStatus },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Citizen: list my own service requests.
exports.getMyRequests = async (req, res) => {
  try {
    const citizen = await Citizen.findOne({ userId: req.user._id });
    if (!citizen) {
      return res.status(404).json({ success: false, message: "Citizen profile not found" });
    }

    const [requests, assigned] = await Promise.all([
      ServiceRequest.find({ citizenId: citizen._id }).sort("-createdAt"),
      hasCurrentOfficer(citizen.gnDivisionId),
    ]);
    const routingStatus = assigned ? "officer_assigned" : "awaiting_officer";
    res.json({
      success: true,
      data: requests.map((request) => ({ ...request.toObject(), routingStatus })),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Officer: list requests for their own assigned division only. A `division`
// query param is accepted for readability/filtering in clients, but it can
// never widen access past the officer's own gnDivisionId — if it names a
// different division, that's rejected rather than silently ignored, so a
// misbehaving/compromised client can't be used to enumerate other divisions.
exports.getDivisionRequests = async (req, res) => {
  try {
    const gn = await GN.findOne({ userId: req.user._id });
    if (!gn) {
      return res.status(404).json({ success: false, message: "GN profile not found" });
    }
    if (!gn.gnDivisionId) {
      return res.status(400).json({
        success: false,
        message: "Your officer account has no assigned GN division yet. Contact an administrator.",
      });
    }

    const { division, status } = req.query;
    if (division && division !== String(gn.gnDivisionId)) {
      return res.status(403).json({
        success: false,
        message: "You can only view service requests for your own division.",
      });
    }
    if (status && !STATUS_VALUES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Must be one of: ${STATUS_VALUES.join(", ")}`,
      });
    }

    const filter = { gnDivisionId: gn.gnDivisionId };
    if (status) filter.status = status;

    const requests = await ServiceRequest.find(filter)
      .populate("citizenId", "fullName nic phone")
      .sort("-createdAt");

    res.json({ success: true, data: requests });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Shared: view one request's detail. Citizens may only view their own;
// officers may only view requests inside their own division. Every view is
// audited, since this reads a citizen's personal record.
exports.getRequestById = async (req, res) => {
  try {
    const request = await ServiceRequest.findById(req.params.id).populate(
      "citizenId",
      "fullName nic phone"
    );
    if (!request) {
      return res.status(404).json({ success: false, message: "Service request not found" });
    }

    if (req.user.role === "citizen") {
      const citizen = await Citizen.findOne({ userId: req.user._id });
      if (!citizen || String(request.citizenId._id) !== String(citizen._id)) {
        return res.status(403).json({ success: false, message: "Not authorized to view this request" });
      }
    } else if (req.user.role === "gn") {
      const gn = await GN.findOne({ userId: req.user._id });
      if (!gn || !gn.gnDivisionId || String(request.gnDivisionId) !== String(gn.gnDivisionId)) {
        return res.status(403).json({ success: false, message: "Not authorized to view this request" });
      }
    }

    logAudit(req, {
      action: "servicerequest.viewed",
      targetType: "ServiceRequest",
      targetId: request._id,
      description: `${req.user.role} (${req.user.email}) viewed service request ${request._id}`,
    });

    res.json({ success: true, data: request });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Officer: update a request's status, scoped to their own division.
exports.updateStatus = async (req, res) => {
  try {
    const { status, decisionNote } = req.body;
    if (!OFFICER_SETTABLE_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `status must be one of: ${OFFICER_SETTABLE_STATUSES.join(", ")}`,
      });
    }

    const gn = await GN.findOne({ userId: req.user._id });
    if (!gn || !gn.gnDivisionId) {
      return res.status(400).json({
        success: false,
        message: "Your officer account has no assigned GN division yet. Contact an administrator.",
      });
    }

    const request = await ServiceRequest.findById(req.params.id);
    if (!request) {
      return res.status(404).json({ success: false, message: "Service request not found" });
    }
    if (String(request.gnDivisionId) !== String(gn.gnDivisionId)) {
      return res.status(403).json({
        success: false,
        message: "You can only update service requests for your own division.",
      });
    }

    const previousStatus = request.status;
    request.status = status;
    if (decisionNote !== undefined) request.decisionNote = decisionNote;
    request.assignedOfficerId = gn._id;
    await request.save();

    logAudit(req, {
      action: "servicerequest.status_updated",
      targetType: "ServiceRequest",
      targetId: request._id,
      description: `Officer ${gn.name} changed service request ${request._id} status: ${previousStatus} -> ${status}`,
      metadata: { previousStatus, status, decisionNote },
    });

    res.json({ success: true, data: request });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
