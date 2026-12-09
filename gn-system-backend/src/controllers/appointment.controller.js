const Appointment = require("../models/Appointment.model");
const Citizen = require("../models/Citizen.model");
const GN = require("../models/GN.model");
const Document = require("../models/Document.model");
const { v4: uuidv4 } = require("uuid");
const QRCode = require("qrcode");
const { sendNotificationEmail } = require("../utils/email");
const { logAudit } = require("../utils/auditLog");
const { recommendSlots } = require("../utils/recommendSlot");
const { hasVerifiedNic, hasForeignNicUpload } = require("../utils/applicationReview");
const { ensureApplicantNicChecklist, applicantNicIssue } = require("../utils/applicantNic");

const ALL_SLOTS = [
  "08:30 - 09:00", "09:00 - 09:30", "09:30 - 10:00",
  "10:00 - 10:30", "10:30 - 11:00", "11:00 - 11:30",
  "13:30 - 14:00", "14:00 - 14:30", "14:30 - 15:00",
  "15:00 - 15:30", "15:30 - 16:00",
];

const formatDate = (d) => new Date(d).toLocaleDateString("en-LK", { year: "numeric", month: "long", day: "numeric" });
const formatDoc = (t) => (t || "").replace(/_/g, " ");
// Citizens can opt out of email notifications from their profile page;
// respect that everywhere we're about to email a citizen (default true).
const citizenWantsEmail = (citizen) => citizen?.notificationPreferences?.email !== false;

// Look up the citizen's own account email (Citizen has no email field —
// it lives on the linked User document) and the GN officer's email, in one
// place so every notification call below stays short.
const getCitizenEmail = async (citizenId) => {
  const citizen = await Citizen.findById(citizenId).populate("userId", "email");
  return { citizen, email: citizen && citizenWantsEmail(citizen) ? citizen?.userId?.email : null };
};
const getGnEmail = async (gnId) => {
  const gn = await GN.findById(gnId).populate("userId", "email");
  return { gn, email: gn?.userId?.email };
};

// Citizen: Book an appointment
exports.bookAppointment = async (req, res) => {
  try {
    const { documentType, appointmentDate, timeSlot } = req.body;

    const citizen = await Citizen.findOne({ userId: req.user._id });
    if (!citizen) {
      return res
        .status(404)
        .json({ success: false, message: "Citizen profile not found" });
    }

    // A booking must correspond to a document application the citizen has
    // actually submitted for review. Supporting uploads may arrive later,
    // but a client cannot book without an application.
    const submittedDocument = await Document.findOne({
      citizenId: citizen._id,
      documentType,
      status: { $nin: ["draft", "withdrawn"] },
      deletedByCitizenAt: null,
    }).sort("-createdAt");
    if (!submittedDocument) {
      return res.status(400).json({
        success: false,
        message: "Please submit your document application for this service before booking an appointment.",
      });
    }
    ensureApplicantNicChecklist(submittedDocument);
    const nicIssue = applicantNicIssue(submittedDocument, citizen);
    if (nicIssue) return res.status(409).json({ success: false, message: nicIssue });
    // The submitted document's officer was derived from the citizen's actual
    // GNDivision assignment at creation time. Ignore any stale or conflicting
    // officer ID supplied by the browser and keep the appointment linked to
    // the same officer as its application.
    const gnId = submittedDocument.gnId;

    // Fast-path check for a clear error message; the unique partial index
    // on Appointment (gnId + appointmentDate + timeSlot, slotActive: true)
    // is the actual race-proof guard against double-booking below.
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

    let appointment;
    try {
      appointment = await Appointment.create({
        citizenId: citizen._id,
        documentId: submittedDocument._id,
        gnId,
        documentType,
        appointmentDate: new Date(appointmentDate),
        timeSlot,
        qrToken,
        qrCode,
        status: "pending",
        slotActive: true,
      });
    } catch (createErr) {
      if (createErr.code === 11000) {
        return res.status(409).json({
          success: false,
          message: "This time slot is already booked. Please choose another.",
        });
      }
      throw createErr;
    }

    // Notify GN via socket
    req.io.to(`gn_${gnId}`).emit("appointment:new", {
      appointmentId: appointment._id,
      citizenName: citizen.fullName,
      documentType,
      appointmentDate,
      timeSlot,
    });

    const gn = await GN.findById(gnId).populate("userId", "email");

    // Tell the citizen that the officer must review this request.
    // Fire-and-forget: notification failures never block the booking.
    if (citizenWantsEmail(citizen)) {
      sendNotificationEmail({
        toEmail: req.user.email,
        toName: citizen.fullName,
        subject: "Appointment Request Received — GN Smart Services",
        message:
          `Your appointment request has been received and is awaiting GN officer approval.\n\n` +
          `Service: ${formatDoc(documentType)}\n` +
          `Officer: ${gn?.name || "—"} (${gn?.divisionName || "—"})\n` +
          `Date: ${formatDate(appointmentDate)}\n` +
          `Time slot: ${timeSlot}\n\n` +
          `You will receive an update when the GN officer approves or rejects this request.`,
        type: "appointment_booked",
        recipientUser: req.user._id,
        relatedType: "Appointment",
        relatedId: appointment._id,
      });
    }
    if (gn?.userId?.email) {
      sendNotificationEmail({
        toEmail: gn.userId.email,
        toName: gn.name,
        subject: "New Appointment Request",
        message:
          `${citizen.fullName} requested an appointment for ${formatDoc(documentType)} ` +
          `on ${formatDate(appointmentDate)} at ${timeSlot}.`,
        type: "appointment_booked",
        recipientUser: gn.userId._id,
        relatedType: "Appointment",
        relatedId: appointment._id,
      });
    }

    logAudit(req, {
      action: "appointment.booked",
      targetType: "Appointment",
      targetId: appointment._id,
      description: `${citizen.fullName} booked a ${formatDoc(documentType)} appointment for ${formatDate(appointmentDate)} (${timeSlot})`,
      metadata: { gnId, documentType, appointmentDate, timeSlot },
    });

    res.status(201).json({
      success: true,
      message: "Appointment request submitted for GN officer review",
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
    if (!citizen) {
      return res.status(404).json({ success: false, message: "Citizen profile not found" });
    }
    const appointments = await Appointment.find({ citizenId: citizen._id })
      .populate("gnId", "name divisionName phone")
      .sort("-appointmentDate");

    res.json({ success: true, data: appointments });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GN: Get appointments by status and/or date. Pending requests may span dates.
exports.getGNAppointments = async (req, res) => {
  try {
    const { date, status } = req.query;
    const gn = await GN.findOne({ userId: req.user._id });
    if (!gn) {
      return res.status(404).json({ success: false, message: "GN profile not found" });
    }

    const filter = { gnId: gn._id };
    if (status) {
      if (!["pending", "confirmed", "in_progress", "completed", "cancelled"].includes(status)) {
        return res.status(400).json({ success: false, message: "Invalid appointment status" });
      }
      filter.status = status;
    }
    if (date) {
      const start = new Date(date);
      if (Number.isNaN(start.getTime())) {
        return res.status(400).json({ success: false, message: "Invalid appointment date" });
      }
      start.setHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setHours(23, 59, 59, 999);
      filter.appointmentDate = { $gte: start, $lte: end };
    }

    const appointments = await Appointment.find(filter)
      .populate("citizenId", "fullName nic phone address")
      .sort("appointmentDate timeSlot");

    res.json({ success: true, data: appointments });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GN: Get available time slots for a date
exports.getAvailableSlots = async (req, res) => {
  try {
    const { gnId, date } = req.query;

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

// Citizen: Feature 4 — Smart Appointment Recommendation.
// Ranks open slots (already excluding field-duty/leave) by officer workload,
// document readiness, a rule-based priority signal, and slot earliness, with
// a short explainable reason per slot.
exports.recommendSlot = async (req, res) => {
  try {
    const { gnId, date, documentId, documentType } = req.query;
    if (!gnId || !date) {
      return res.status(400).json({ success: false, message: "gnId and date are required" });
    }

    const citizen = await Citizen.findOne({ userId: req.user._id });
    if (!citizen) {
      return res.status(404).json({ success: false, message: "Citizen profile not found" });
    }

    const result = await recommendSlots({
      gnId,
      date,
      documentId,
      documentType,
      citizenId: citizen._id,
    });

    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Cancel appointment
exports.cancelAppointment = async (req, res) => {
  try {
    const { appointmentId } = req.params;
    const { reason } = req.body;
    const citizen = await Citizen.findOne({ userId: req.user._id });
    if (!citizen) {
      return res.status(404).json({ success: false, message: "Citizen profile not found" });
    }

    const appointment = await Appointment.findOneAndUpdate(
      { _id: appointmentId, citizenId: citizen._id, status: { $in: ["pending", "confirmed"] } },
      { status: "cancelled", statusReason: reason || "Cancelled by citizen", slotActive: false },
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

    const { email: gnEmail, gn } = await getGnEmail(appointment.gnId);
    if (gnEmail) {
      sendNotificationEmail({
        toEmail: gnEmail,
        toName: gn?.name,
        subject: "Appointment Cancelled by Citizen",
        message:
          `${citizen.fullName} cancelled their appointment on ${formatDate(appointment.appointmentDate)} ` +
          `at ${appointment.timeSlot}.${reason ? `\nReason: ${reason}` : ""}`,
        type: "appointment_cancelled",
        recipientUser: gn?.userId,
        relatedType: "Appointment",
        relatedId: appointment._id,
      });
    }

    logAudit(req, {
      action: "appointment.cancelled",
      targetType: "Appointment",
      targetId: appointment._id,
      description: `${citizen.fullName} cancelled their appointment on ${formatDate(appointment.appointmentDate)} (${appointment.timeSlot})`,
      metadata: { reason },
    });

    res.json({ success: true, message: "Appointment cancelled" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const STATUS_MESSAGES = {
  confirmed: "Your appointment has been approved and confirmed by the GN Officer.",
  in_progress: "Your appointment is now in progress at the GN office.",
  completed: "Your appointment has been marked completed. Thank you for visiting.",
  cancelled: "Your appointment was declined by the GN Officer.",
};

exports.updateAppointmentStatus = async (req, res) => {
  try {
    const { appointmentId } = req.params;
    const { status, notes } = req.body;

    const validStatuses = ["pending", "confirmed", "in_progress", "completed", "cancelled"];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: "Invalid status value" });
    }

    const gn = await GN.findOne({ userId: req.user._id });
    if (!gn) {
      return res.status(404).json({ success: false, message: "GN profile not found" });
    }

    const existing = await Appointment.findOne({ _id: appointmentId, gnId: gn._id });
    if (!existing) {
      return res.status(404).json({ success: false, message: "Appointment not found" });
    }
    if (["completed", "cancelled"].includes(existing.status)) {
      return res.status(409).json({
        success: false,
        message: `Cannot change status of an appointment that is already ${existing.status}`,
      });
    }
    if (existing.status === "pending" && !["confirmed", "cancelled"].includes(status)) {
      return res.status(409).json({ success: false, message: "The pending appointment must be approved or rejected first" });
    }
    if (status === "pending" && existing.status !== "pending") {
      return res.status(409).json({ success: false, message: "A reviewed appointment cannot return to pending" });
    }

    if (status === "confirmed") {
      if (existing.status !== "pending") {
        return res.status(409).json({ success: false, message: "Only pending requests can be approved" });
      }
      if (existing.documentId) {
        const application = await Document.findOne({ _id: existing.documentId, citizenId: existing.citizenId, gnId: gn._id });
        const applicant = await Citizen.findById(existing.citizenId);
        if (!application || !["submitted", "under_review", "approved"].includes(application.status) ||
            !applicant || applicantNicIssue(application, applicant) || !hasVerifiedNic(applicant) || hasForeignNicUpload(application, applicant)) {
          return res.status(409).json({ success: false, message: "Review and confirm the applicant's NIC before approving this appointment." });
        }
      } else if (!existing.meetingRequestId) {
        return res.status(409).json({ success: false, message: "A submitted service application is required before approval." });
      }
    }

    const update = { status, notes: notes || undefined };
    if (status === "cancelled") update.statusReason = notes || "Declined by GN Officer";
    if (["cancelled", "completed"].includes(status)) update.slotActive = false;

    const appointment = await Appointment.findByIdAndUpdate(appointmentId, update, { new: true })
      .populate("citizenId", "fullName userId notificationPreferences")
      .populate({ path: "citizenId", populate: { path: "userId", select: "email" } });

    req.io.to(`citizen_${appointment.citizenId._id}`).emit("appointment:status_updated", {
      appointmentId,
      status,
      notes,
    });

    const citizenEmail = appointment.citizenId?.userId?.email;
    if (citizenEmail && citizenWantsEmail(appointment.citizenId)) {
      sendNotificationEmail({
        toEmail: citizenEmail,
        toName: appointment.citizenId.fullName,
        subject: `Appointment ${status === "cancelled" ? "Declined" : "Update"} — GN Smart Services`,
        message:
          `${STATUS_MESSAGES[status] || `Your appointment status is now: ${status}.`}\n\n` +
          `Date: ${formatDate(appointment.appointmentDate)}\nTime slot: ${appointment.timeSlot}` +
          (notes ? `\n\nNote from officer: ${notes}` : ""),
        type: status === "cancelled" ? "appointment_rejected" : "appointment_approved",
        recipientUser: appointment.citizenId.userId._id,
        relatedType: "Appointment",
        relatedId: appointment._id,
      });
    }

    logAudit(req, {
      action: `appointment.${status}`,
      targetType: "Appointment",
      targetId: appointment._id,
      description: `Officer ${gn.name} set appointment status to "${status}"${notes ? ` (${notes})` : ""}`,
      metadata: { status, notes },
    });

    res.json({ success: true, message: "Appointment status updated", data: appointment });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GN: explicitly reject a pending appointment with a required reason.
// (updateAppointmentStatus above still supports status:"cancelled" for
// backward compatibility, but this is the dedicated, validated endpoint the
// Officer UI should use for rejections.)
exports.rejectAppointment = async (req, res) => {
  try {
    const { appointmentId } = req.params;
    const { reason } = req.body;
    if (!reason || !reason.trim()) {
      return res.status(400).json({ success: false, message: "A rejection reason is required" });
    }

    const gn = await GN.findOne({ userId: req.user._id });
    if (!gn) {
      return res.status(404).json({ success: false, message: "GN profile not found" });
    }

    const appointment = await Appointment.findOneAndUpdate(
      { _id: appointmentId, gnId: gn._id, status: "pending" },
      { status: "cancelled", statusReason: reason, slotActive: false },
      { new: true }
    )
      .populate("citizenId", "fullName userId notificationPreferences")
      .populate({ path: "citizenId", populate: { path: "userId", select: "email" } });

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found or is not pending",
      });
    }

    req.io.to(`citizen_${appointment.citizenId._id}`).emit("appointment:status_updated", {
      appointmentId,
      status: "cancelled",
      notes: reason,
    });

    const citizenEmail = appointment.citizenId?.userId?.email;
    if (citizenEmail && citizenWantsEmail(appointment.citizenId)) {
      sendNotificationEmail({
        toEmail: citizenEmail,
        toName: appointment.citizenId.fullName,
        subject: "Appointment Rejected — GN Smart Services",
        message:
          `Your appointment request for ${formatDate(appointment.appointmentDate)} (${appointment.timeSlot}) ` +
          `was declined by the GN Officer.\n\nReason: ${reason}\n\nYou're welcome to book another slot.`,
        type: "appointment_rejected",
        recipientUser: appointment.citizenId.userId._id,
        relatedType: "Appointment",
        relatedId: appointment._id,
      });
    }

    logAudit(req, {
      action: "appointment.rejected",
      targetType: "Appointment",
      targetId: appointment._id,
      description: `Officer ${gn.name} rejected appointment: ${reason}`,
      metadata: { reason },
    });

    res.json({ success: true, message: "Appointment rejected", data: appointment });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Reschedule an appointment to a new date/time slot. Either the citizen who
// owns it or the GN officer handling it can initiate this; both directions
// need slot-conflict checking and both parties get notified.
exports.rescheduleAppointment = async (req, res) => {
  try {
    const { appointmentId } = req.params;
    const { appointmentDate, timeSlot, reason } = req.body;

    if (!appointmentDate || !timeSlot) {
      return res.status(400).json({ success: false, message: "New date and time slot are required" });
    }
    if (!ALL_SLOTS.includes(timeSlot)) {
      return res.status(400).json({ success: false, message: "Invalid time slot" });
    }

    let appointment;
    let actorName;
    let rescheduledBy;

    if (req.user.role === "citizen") {
      const citizen = await Citizen.findOne({ userId: req.user._id });
      if (!citizen) return res.status(404).json({ success: false, message: "Citizen profile not found" });
      appointment = await Appointment.findOne({
        _id: appointmentId,
        citizenId: citizen._id,
        status: { $in: ["pending", "confirmed"] },
      });
      actorName = citizen.fullName;
      rescheduledBy = "citizen";
    } else if (req.user.role === "gn") {
      const gn = await GN.findOne({ userId: req.user._id });
      if (!gn) return res.status(404).json({ success: false, message: "GN profile not found" });
      appointment = await Appointment.findOne({
        _id: appointmentId,
        gnId: gn._id,
        status: { $in: ["pending", "confirmed"] },
      });
      actorName = gn.name;
      rescheduledBy = "gn";
    } else {
      return res.status(403).json({ success: false, message: "Not authorized to reschedule appointments" });
    }

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found or cannot be rescheduled",
      });
    }

    const newDate = new Date(appointmentDate);
    const sameSlot =
      newDate.toDateString() === new Date(appointment.appointmentDate).toDateString() &&
      timeSlot === appointment.timeSlot;
    if (sameSlot) {
      return res.status(400).json({ success: false, message: "New date/time is the same as the current one" });
    }

    const start = new Date(newDate); start.setHours(0, 0, 0, 0);
    const end = new Date(newDate); end.setHours(23, 59, 59, 999);
    const conflict = await Appointment.findOne({
      _id: { $ne: appointment._id },
      gnId: appointment.gnId,
      appointmentDate: { $gte: start, $lte: end },
      timeSlot,
      status: { $in: ["pending", "confirmed"] },
    });
    if (conflict) {
      return res.status(409).json({
        success: false,
        message: "That time slot is already booked. Please choose another.",
      });
    }

    const previousDate = appointment.appointmentDate;
    const previousTimeSlot = appointment.timeSlot;

    appointment.rescheduleHistory.push({
      previousDate,
      previousTimeSlot,
      newDate,
      newTimeSlot: timeSlot,
      rescheduledBy,
      reason,
    });
    appointment.appointmentDate = newDate;
    appointment.timeSlot = timeSlot;
    // A reschedule re-opens approval for officer-initiated confirmations,
    // but if the citizen simply moved a still-pending request it stays pending.
    if (appointment.status === "confirmed") appointment.status = "pending";
    try {
      await appointment.save();
    } catch (saveErr) {
      if (saveErr.code === 11000) {
        return res.status(409).json({
          success: false,
          message: "That time slot is already booked. Please choose another.",
        });
      }
      throw saveErr;
    }

    const populated = await Appointment.findById(appointment._id)
      .populate("citizenId", "fullName userId notificationPreferences")
      .populate({ path: "citizenId", populate: { path: "userId", select: "email" } })
      .populate("gnId", "name userId")
      .populate({ path: "gnId", populate: { path: "userId", select: "email" } });

    req.io.to(`citizen_${populated.citizenId._id}`).emit("appointment:rescheduled", {
      appointmentId, appointmentDate: newDate, timeSlot,
    });
    req.io.to(`gn_${populated.gnId._id}`).emit("appointment:rescheduled", {
      appointmentId, appointmentDate: newDate, timeSlot,
    });

    const summary =
      `Appointment moved from ${formatDate(previousDate)} (${previousTimeSlot}) to ` +
      `${formatDate(newDate)} (${timeSlot}), requested by ${actorName}.` +
      (reason ? `\nReason: ${reason}` : "") +
      `\nNote: this now requires the officer's approval again.`;

    const citizenEmail = populated.citizenId?.userId?.email;
    if (citizenEmail && citizenWantsEmail(populated.citizenId)) {
      sendNotificationEmail({
        toEmail: citizenEmail,
        toName: populated.citizenId.fullName,
        subject: "Appointment Rescheduled — GN Smart Services",
        message: summary,
        type: "appointment_rescheduled",
        recipientUser: populated.citizenId.userId._id,
        relatedType: "Appointment",
        relatedId: appointment._id,
      });
    }
    const gnEmail = populated.gnId?.userId?.email;
    if (gnEmail) {
      sendNotificationEmail({
        toEmail: gnEmail,
        toName: populated.gnId.name,
        subject: "Appointment Rescheduled",
        message: summary,
        type: "appointment_rescheduled",
        recipientUser: populated.gnId.userId._id,
        relatedType: "Appointment",
        relatedId: appointment._id,
      });
    }

    logAudit(req, {
      action: "appointment.rescheduled",
      targetType: "Appointment",
      targetId: appointment._id,
      description: summary,
      metadata: { previousDate, previousTimeSlot, newDate, timeSlot, rescheduledBy, reason },
    });

    res.json({ success: true, message: "Appointment rescheduled", data: populated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GN digitally signs a reviewed appointment.
exports.signAppointment = async (req, res) => {
  try {
    const { appointmentId, signatureData } = req.body;
    const gn = await GN.findOne({ userId: req.user._id });
    if (!gn) {
      return res.status(404).json({ success: false, message: "GN profile not found" });
    }

    const appointmentToSign = await Appointment.findOne({ _id: appointmentId, gnId: gn._id });
    if (!appointmentToSign) {
      return res.status(404).json({ success: false, message: "Appointment not found or not assigned to you" });
    }
    const applicant = await Citizen.findById(appointmentToSign.citizenId);
    const applicationQuery = {
      citizenId: appointmentToSign.citizenId,
      gnId: gn._id,
      documentType: appointmentToSign.documentType,
      ...(appointmentToSign.documentId ? { _id: appointmentToSign.documentId } : {}),
    };
    const application = appointmentToSign.documentId
      ? await Document.findOne(applicationQuery)
      : await Document.findOne(applicationQuery).sort("-createdAt");
    if (appointmentToSign.status !== "confirmed" || !applicant || !application || application.status !== "approved" || !hasVerifiedNic(applicant) || hasForeignNicUpload(application, applicant)) {
      return res.status(409).json({ success: false, message: "The appointment, application, and applicant NIC must be approved before signing." });
    }

    const appointment = await Appointment.findOneAndUpdate(
      { _id: appointmentId, gnId: gn._id },
      {
        signatureData,
        signedAt: new Date(),
        signedBy: gn._id,
        status: "completed",
        slotActive: false,
      },
      { new: true }
    ).populate("citizenId", "fullName");

    if (!appointment) {
      return res.status(404).json({ success: false, message: "Appointment not found or not assigned to you" });
    }

    // Notify citizen
    req.io
      .to(`citizen_${appointment.citizenId._id}`)
      .emit("appointment:signed", {
        appointmentId,
        message: "Your document has been approved and signed by the GN Officer",
        signedAt: appointment.signedAt,
      });

    const { email: citizenEmail } = await getCitizenEmail(appointment.citizenId._id);
    if (citizenEmail) {
      sendNotificationEmail({
        toEmail: citizenEmail,
        toName: appointment.citizenId.fullName,
        subject: "Document Signed & Approved — GN Smart Services",
        message: `Your document has been digitally signed and approved by ${gn.name}. You may now download or collect it.`,
        type: "appointment_signed",
        relatedType: "Appointment",
        relatedId: appointment._id,
      });
    }

    logAudit(req, {
      action: "appointment.signed",
      targetType: "Appointment",
      targetId: appointment._id,
      description: `Officer ${gn.name} digitally signed appointment for ${appointment.citizenId.fullName}`,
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
