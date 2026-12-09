const QRCode = require("qrcode");
const { v4: uuidv4 } = require("uuid");
const Appointment = require("../models/Appointment.model");
const Citizen = require("../models/Citizen.model");

// Generate QR code for an appointment
exports.generateQR = async (req, res) => {
  try {
    const { appointmentId } = req.params;
    const appointment = await Appointment.findById(appointmentId).populate(
      "citizenId"
    );

    if (!appointment) {
      return res
        .status(404)
        .json({ success: false, message: "Appointment not found" });
    }

    // Ensure requester owns this appointment
    const citizen = await Citizen.findOne({ userId: req.user._id });
    if (!citizen) {
      return res.status(404).json({ success: false, message: "Citizen profile not found" });
    }
    if (appointment.citizenId._id.toString() !== citizen._id.toString()) {
      return res.status(403).json({ success: false, message: "Forbidden" });
    }

    if (appointment.status !== "confirmed") {
      return res.status(409).json({ success: false, message: "Only confirmed appointments have a valid check-in code" });
    }

    if (appointment.qrCode && appointment.qrToken) {
      return res.json({ success: true, data: { qrCode: appointment.qrCode, qrToken: appointment.qrToken } });
    }

    // Generate unique token
    const qrToken = uuidv4();

    // QR payload: just the token (server does the lookup)
    const qrPayload = JSON.stringify({
      token: qrToken,
      appointmentId: appointment._id.toString(),
    });

    const qrCode = await QRCode.toDataURL(qrPayload, {
      errorCorrectionLevel: "H",
      width: 300,
    });

    // Save token to appointment
    await Appointment.findByIdAndUpdate(appointmentId, { qrCode, qrToken });

    res.json({
      success: true,
      data: { qrCode, qrToken },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Feature 3: GN scans QR to get citizen details
exports.scanQR = async (req, res) => {
  try {
    let qrToken = req.body?.qrToken;
    if (typeof qrToken !== "string" || !qrToken.trim()) {
      return res.status(400).json({ success: false, message: "Enter or scan an appointment QR code" });
    }
    qrToken = qrToken.trim();
    // The image stores a JSON payload; the printed fallback displays the UUID.
    if (qrToken.startsWith("{")) {
      try { qrToken = JSON.parse(qrToken).token; } catch (_) { qrToken = null; }
    }
    if (typeof qrToken !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(qrToken)) {
      return res.status(400).json({ success: false, message: "This is not a valid appointment QR code" });
    }

    const appointment = await Appointment.findOne({ qrToken })
      .populate({
        path: "citizenId",
        populate: { path: "userId", select: "email" },
      })
      .populate("gnId");

    if (!appointment) {
      return res
        .status(404)
        .json({ success: false, message: "Invalid or expired QR code" });
    }

    // Mark as scanned
    const gnRecord = await require("../models/GN.model").findOne({
      userId: req.user._id,
    });
    if (!gnRecord) {
      return res.status(404).json({ success: false, message: "GN profile not found" });
    }

    // Confirm this appointment actually belongs to the scanning officer —
    // without this check, any officer could advance/claim another officer's
    // citizen appointment by scanning (or replaying) its QR token.
    if (String(appointment.gnId?._id || appointment.gnId) !== String(gnRecord._id)) {
      return res.status(403).json({ success: false, message: "This appointment belongs to a different GN officer" });
    }

    const checkedIn = await Appointment.findOneAndUpdate(
      { _id: appointment._id, gnId: gnRecord._id, status: "confirmed", qrScannedAt: { $exists: false } },
      { qrScannedAt: new Date(), qrScannedBy: gnRecord._id, status: "in_progress" },
      { new: true }
    );
    if (!checkedIn) {
      return res.status(409).json({ success: false, message: "This appointment is cancelled, completed, or already checked in" });
    }

    // Emit to GN's device
    req.io.to(`gn_${gnRecord._id}`).emit("qr:scanned", {
      appointmentId: appointment._id,
      citizen: {
        name: appointment.citizenId.fullName,
        nic: appointment.citizenId.nic,
        phone: appointment.citizenId.phone,
        address: appointment.citizenId.address,
      },
      documentType: appointment.documentType,
      appointmentDate: appointment.appointmentDate,
    });

    res.json({
      success: true,
      message: "QR verified successfully",
      data: {
        appointmentId: appointment._id,
        citizen: {
          name: appointment.citizenId.fullName,
          nic: appointment.citizenId.nic,
          phone: appointment.citizenId.phone,
          address: appointment.citizenId.address,
          divisionId: appointment.citizenId.divisionId,
        },
        documentType: appointment.documentType,
        timeSlot: appointment.timeSlot,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
