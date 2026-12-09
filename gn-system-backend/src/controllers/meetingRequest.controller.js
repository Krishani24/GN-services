const Citizen = require("../models/Citizen.model");
const GN = require("../models/GN.model");
const GNDivision = require("../models/GNDivision.model");
const MeetingRequest = require("../models/MeetingRequest.model");
const Appointment = require("../models/Appointment.model");
const { availableMeetingSlots, parseDay } = require("../utils/meetingAvailability");
const { v4: uuidv4 } = require("uuid");
const QRCode = require("qrcode");

const fail = (res, error) => res.status(500).json({ success: false, message: error.message });

exports.create = async (req, res) => {
  try {
    const reason = typeof req.body.reason === "string" ? req.body.reason.trim() : "";
    if (!reason || reason.length > 500) return res.status(400).json({ success: false, message: "Enter a meeting reason of up to 500 characters." });
    const citizen = await Citizen.findOne({ userId: req.user._id });
    if (!citizen) return res.status(404).json({ success: false, message: "Citizen profile not found." });
    const division = await GNDivision.findById(citizen.gnDivisionId);
    const officer = division?.assignedOfficerId && await GN.findById(division.assignedOfficerId).populate("userId", "isActive");
    if (!officer || officer.archivedAt || !officer.userId?.isActive) return res.status(409).json({ success: false, message: "No active GN officer is assigned to your division yet." });
    const request = await MeetingRequest.create({ citizenId: citizen._id, gnId: officer._id, gnDivisionId: division._id, reason });
    res.status(201).json({ success: true, data: request });
  } catch (error) { fail(res, error); }
};

exports.mine = async (req, res) => {
  try {
    const citizen = await Citizen.findOne({ userId: req.user._id });
    if (!citizen) return res.status(404).json({ success: false, message: "Citizen profile not found." });
    const requests = await MeetingRequest.find({ citizenId: citizen._id }).populate("gnId", "name divisionName").populate("appointmentId", "appointmentDate timeSlot status").sort("-createdAt");
    res.json({ success: true, data: requests });
  } catch (error) { fail(res, error); }
};

exports.officerList = async (req, res) => {
  try {
    const gn = await GN.findOne({ userId: req.user._id });
    if (!gn || gn.archivedAt) return res.status(404).json({ success: false, message: "GN officer profile not found." });
    const requests = await MeetingRequest.find({ gnId: gn._id }).populate("citizenId", "fullName nic phone address").populate("appointmentId", "appointmentDate timeSlot status").sort("-createdAt");
    res.json({ success: true, data: requests });
  } catch (error) { fail(res, error); }
};

exports.respond = async (req, res) => {
  try {
    const gn = await GN.findOne({ userId: req.user._id });
    if (!gn || gn.archivedAt) return res.status(404).json({ success: false, message: "GN officer profile not found." });
    const { decision } = req.body;
    const note = typeof req.body.note === "string" ? req.body.note.trim() : "";
    if (!["accepted", "declined"].includes(decision) || note.length > 500) return res.status(400).json({ success: false, message: "Invalid decision or note." });
    const assigned = await MeetingRequest.findOne({ _id: req.params.id, gnId: gn._id, status: "pending" }).select("gnDivisionId");
    const division = assigned && await GNDivision.findOne({ _id: assigned.gnDivisionId, assignedOfficerId: gn._id });
    if (!division) return res.status(404).json({ success: false, message: "Pending meeting request not assigned to this officer." });
    const request = await MeetingRequest.findOneAndUpdate(
      { _id: req.params.id, gnId: gn._id, status: "pending" },
      { status: decision, officerNote: note, respondedAt: new Date() },
      { new: true }
    );
    if (!request) return res.status(404).json({ success: false, message: "Pending meeting request not found for this officer." });
    res.json({ success: true, data: request });
  } catch (error) { fail(res, error); }
};

exports.slots = async (req, res) => {
  try {
    const citizen = await Citizen.findOne({ userId: req.user._id });
    const request = citizen && await MeetingRequest.findOne({ _id: req.params.id, citizenId: citizen._id, status: "accepted" });
    if (!request) return res.status(403).json({ success: false, message: "This meeting request is not accepted for your account." });
    if (!parseDay(req.query.date)) return res.status(400).json({ success: false, message: "Use a valid YYYY-MM-DD date." });
    const available = await availableMeetingSlots(request.gnId, req.query.date);
    res.json({ success: true, data: { available } });
  } catch (error) { fail(res, error); }
};

exports.book = async (req, res) => {
  try {
    const citizen = await Citizen.findOne({ userId: req.user._id });
    const request = citizen && await MeetingRequest.findOne({ _id: req.params.id, citizenId: citizen._id, status: "accepted" });
    if (!request) return res.status(403).json({ success: false, message: "This meeting request is not accepted for your account." });
    const { date, timeSlot } = req.body;
    const day = parseDay(date);
    if (!day || typeof timeSlot !== "string") return res.status(400).json({ success: false, message: "Choose a valid date and time slot." });
    const available = await availableMeetingSlots(request.gnId, date);
    if (!available.includes(timeSlot)) return res.status(409).json({ success: false, message: "This slot is no longer available. Please choose another." });
    const qrToken = uuidv4();
    const qrCode = await QRCode.toDataURL(JSON.stringify({ token: qrToken }), { errorCorrectionLevel: "H", width: 300 });
    let appointment;
    try {
      appointment = await Appointment.create({
        citizenId: citizen._id, gnId: request.gnId, meetingRequestId: request._id,
        documentType: "gn_meeting", appointmentDate: day, timeSlot,
        status: "confirmed", slotActive: true, qrToken, qrCode,
      });
    } catch (error) {
      if (error.code === 11000) return res.status(409).json({ success: false, message: "This request is already booked or the slot was taken. Please choose another." });
      throw error;
    }
    await MeetingRequest.updateOne({ _id: request._id }, { status: "booked", appointmentId: appointment._id });
    res.status(201).json({ success: true, data: appointment });
  } catch (error) { fail(res, error); }
};
