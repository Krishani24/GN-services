const Appointment = require("../models/Appointment.model");
const Citizen = require("../models/Citizen.model");
const GN = require("../models/GN.model");
const { v4: uuidv4 } = require("uuid");
const QRCode = require("qrcode");

// Citizen: Book an appointment
exports.bookAppointment = async (req, res) => {
  try {
    const { gnId, documentType, appointmentDate, timeSlot } = req.body;

    const citizen = await Citizen.findOne({ userId: req.user._id });
    if (!citizen) {
      return res
        .status(404)
        .json({ success: false, message: "Citizen profile not found" });
    }

    // Check for slot conflicts
    const conflict = await Appointment.findOne({
      gnId,
      appointmentDate: new Date(appointmentDate),
      timeSlot,
      status: { $in: ["pending", "confirmed"] },
    });

    if (conflict) {
      return res.status(409).json({
        success: false,
        message: "This time slot is already booked. Please choose another.",
      });
    }

    // Generate QR token
    const qrToken = uuidv4();
    const qrPayload = JSON.stringify({ token: qrToken });
    const qrCode = await QRCode.toDataURL(qrPayload, {
      errorCorrectionLevel: "H",
      width: 300,
    });

    const appointment = await Appointment.create({
      citizenId: citizen._id,
      gnId,
      documentType,
      appointmentDate: new Date(appointmentDate),
      timeSlot,
      qrToken,
      qrCode,
      status: "confirmed",
    });

    // Notify GN via socket
    req.io.to(`gn_${gnId}`).emit("appointment:new", {
      appointmentId: appointment._id,
      citizenName: citizen.fullName,
      documentType,
      appointmentDate,
      timeSlot,
    });

    res.status(201).json({
      success: true,
      message: "Appointment booked successfully",
      data: { appointment, qrCode },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Citizen: Get my appointments
exports.getMyAppointments = async (req, res) => {
  try {
    const citizen = await Citizen.findOne({ userId: req.user._id });
    const appointments = await Appointment.find({ citizenId: citizen._id })
      .populate("gnId", "name divisionName phone")
      .sort("-appointmentDate");

    res.json({ success: true, data: appointments });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GN: Get appointments for a date
exports.getGNAppointments = async (req, res) => {
  try {
    const { date } = req.query;
    const gn = await GN.findOne({ userId: req.user._id });

    const start = new Date(date);
    start.setHours(0, 0, 0, 0);
    const end = new Date(date);
    end.setHours(23, 59, 59, 999);

    const appointments = await Appointment.find({
      gnId: gn._id,
      appointmentDate: { $gte: start, $lte: end },
    })
      .populate("citizenId", "fullName nic phone address")
      .sort("timeSlot");

    res.json({ success: true, data: appointments });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GN: Get available time slots for a date
exports.getAvailableSlots = async (req, res) => {
  try {
    const { gnId, date } = req.query;

    const ALL_SLOTS = [
      "08:30 - 09:00", "09:00 - 09:30", "09:30 - 10:00",
      "10:00 - 10:30", "10:30 - 11:00", "11:00 - 11:30",
      "13:30 - 14:00", "14:00 - 14:30", "14:30 - 15:00",
      "15:00 - 15:30", "15:30 - 16:00",
    ];

    const start = new Date(date);
    start.setHours(0, 0, 0, 0);
    const end = new Date(date);
    end.setHours(23, 59, 59, 999);

    const booked = await Appointment.find({
      gnId,
      appointmentDate: { $gte: start, $lte: end },
      status: { $in: ["pending", "confirmed"] },
    }).select("timeSlot");

    const bookedSlots = booked.map((a) => a.timeSlot);
    const available = ALL_SLOTS.filter((slot) => !bookedSlots.includes(slot));

    res.json({ success: true, data: { available, booked: bookedSlots } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Cancel appointment
exports.cancelAppointment = async (req, res) => {
  try {
    const { appointmentId } = req.params;
    const citizen = await Citizen.findOne({ userId: req.user._id });

    const appointment = await Appointment.findOneAndUpdate(
      { _id: appointmentId, citizenId: citizen._id, status: "confirmed" },
      { status: "cancelled" },
      { new: true }
    );

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found or cannot be cancelled",
      });
    }

    req.io.to(`gn_${appointment.gnId}`).emit("appointment:cancelled", {
      appointmentId,
      timeSlot: appointment.timeSlot,
    });

    res.json({ success: true, message: "Appointment cancelled" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Feature 4: GN digitally signs/approves appointment with MFA verification
exports.signAppointment = async (req, res) => {
  try {
    const { appointmentId, signatureData } = req.body;
    const gn = await GN.findOne({ userId: req.user._id });

    // MFA must have been verified at login — enforce mfaEnabled
    const user = await require("../models/User.model").findById(req.user._id);
    if (!user.mfaEnabled) {
      return res.status(403).json({
        success: false,
        message: "MFA must be enabled to digitally sign documents",
      });
    }

    const appointment = await Appointment.findByIdAndUpdate(
      appointmentId,
      {
        signatureData,
        signedAt: new Date(),
        signedBy: gn._id,
        status: "completed",
      },
      { new: true }
    ).populate("citizenId", "fullName");

    // Notify citizen
    req.io
      .to(`citizen_${appointment.citizenId._id}`)
      .emit("appointment:signed", {
        appointmentId,
        message: "Your document has been approved and signed by the GN Officer",
        signedAt: appointment.signedAt,
      });

    res.json({
      success: true,
      message: "Appointment signed successfully",
      data: appointment,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
