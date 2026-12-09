const GN = require("../models/GN.model");
const Resident = require("../models/Resident.model");
const Citizen = require("../models/Citizen.model");
const GNDivision = require("../models/GNDivision.model");
const { logAudit } = require("../utils/auditLog");

const normalizeNic = (nic) => String(nic || "").trim().toUpperCase();

const getOfficer = async (req, res) => {
  const gn = await GN.findOne({ userId: req.user._id, archivedAt: null });
  if (!gn) {
    res.status(404).json({ success: false, message: "GN profile not found" });
    return null;
  }
  const division = gn.gnDivisionId
    ? await GNDivision.findOne({ _id: gn.gnDivisionId, assignedOfficerId: gn._id })
    : null;
  return { gn, division };
};

exports.getResidents = async (req, res) => {
  try {
    const assignment = await getOfficer(req, res);
    if (!assignment) return;
    const { division } = assignment;
    if (!division) {
      return res.json({ success: true, data: { residents: [], notRegistered: [] } });
    }

    const [residents, citizens] = await Promise.all([
      Resident.find({ gnDivisionId: division._id }).sort({ fullName: 1 }).lean(),
      Citizen.find({ gnDivisionId: division._id }).select("nic").lean(),
    ]);
    const citizenNics = new Set(citizens.map((citizen) => normalizeNic(citizen.nic)));
    const notRegistered = residents.filter(
      (resident) => !citizenNics.has(normalizeNic(resident.nic))
    );

    res.json({
      success: true,
      data: { residents, notRegistered },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.createResident = async (req, res) => {
  try {
    const assignment = await getOfficer(req, res);
    if (!assignment) return;
    const { gn, division } = assignment;
    if (!division) {
      return res.status(409).json({ success: false, message: "No GN division is currently assigned to this officer" });
    }

    const allowedFields = new Set(["fullName", "nic", "phone", "address"]);
    const unexpectedFields = Object.keys(req.body || {}).filter((key) => !allowedFields.has(key));
    if (unexpectedFields.length) {
      return res.status(400).json({
        success: false,
        message: `Unsupported resident field: ${unexpectedFields[0]}`,
      });
    }

    const { fullName, nic, phone, address } = req.body || {};
    if (typeof fullName !== "string" || !fullName.trim() || typeof nic !== "string" || !nic.trim()) {
      return res.status(400).json({
        success: false,
        message: "Full name and NIC are required",
      });
    }
    if (fullName.trim().length > 160 || nic.trim().length > 32) {
      return res.status(400).json({ success: false, message: "Name or NIC is too long" });
    }
    if (phone !== undefined && typeof phone !== "string") {
      return res.status(400).json({ success: false, message: "Phone must be a string" });
    }
    if (address !== undefined && typeof address !== "string") {
      return res.status(400).json({ success: false, message: "Address must be a string" });
    }

    const normalizedNic = normalizeNic(nic);
    const existingResident = await Resident.findOne({ gnDivisionId: division._id, normalizedNic });
    if (existingResident) {
      return res.status(409).json({
        success: false,
        message: "A resident with this NIC is already in your register",
      });
    }

    const resident = await Resident.create({
      fullName: fullName.trim(),
      nic: nic.trim(),
      ...(phone?.trim() && { phone: phone.trim() }),
      ...(address?.trim() && { address: address.trim() }),
      gnId: gn._id,
      gnDivisionId: division._id,
    });

    logAudit(req, {
      action: "resident.created",
      targetType: "Resident",
      targetId: resident._id,
      description: `GN officer added resident ${resident.fullName} to the local register`,
      metadata: { gnId: gn._id },
    });

    res.status(201).json({ success: true, data: resident });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A resident with this NIC is already in your register",
      });
    }
    if (err.name === "ValidationError") {
      return res.status(400).json({ success: false, message: err.message });
    }
    res.status(500).json({ success: false, message: err.message });
  }
};