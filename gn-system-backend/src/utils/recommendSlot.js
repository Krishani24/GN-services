const Appointment = require("../models/Appointment.model");
const GN = require("../models/GN.model");
const Document = require("../models/Document.model");

const ALL_SLOTS = [
  "08:30 - 09:00", "09:00 - 09:30", "09:30 - 10:00",
  "10:00 - 10:30", "10:30 - 11:00", "11:00 - 11:30",
  "13:30 - 14:00", "14:00 - 14:30", "14:30 - 15:00",
  "15:00 - 15:30", "15:30 - 16:00",
];

const DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
const slotRange = (slot) => {
  const [startStr, endStr] = slot.split(" - ");
  return { start: toMinutes(startStr), end: toMinutes(endStr) };
};

/**
 * Feature 4: score each open appointment slot and return ranked
 * recommendations with an explainable reason. Builds on Feature 1
 * (readiness), Feature 2 (duty schedule).
 *
 * Weights (documented, out of 100 total per slot):
 *  - workload (40): fewer existing bookings that day for this officer -> higher score
 *  - readiness (30): citizen's document readiness % scaled directly
 *  - priority (20): rule-based only, no citizen self-declared priority —
 *    a citizen who has previously had an appointment with this officer
 *    rescheduled gets priority, to avoid repeat disruption
 *  - earliness (10): small bonus for earlier slots, all else equal
 *
 * Slots inside the officer's "field" or "leave" duty windows for that
 * weekday are excluded entirely, not just deprioritized.
 */
const recommendSlots = async ({ gnId, date, documentId, documentType, citizenId }) => {
  const gn = await GN.findById(gnId);
  if (!gn) throw new Error("GN not found");

  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const end = new Date(date);
  end.setHours(23, 59, 59, 999);

  const dayAppointments = await Appointment.find({
    gnId,
    appointmentDate: { $gte: start, $lte: end },
    status: { $in: ["pending", "confirmed"] },
  }).select("timeSlot");

  const bookedSlots = new Set(dayAppointments.map((a) => a.timeSlot));
  const bookedCountForDay = dayAppointments.length;

  const weekday = DAY_NAMES[new Date(date).getDay()];
  const blockedRanges = (gn.dutySchedule || [])
    .filter((d) => d.day === weekday && ["field", "leave"].includes(d.type))
    .map((d) => ({ ...toMinutesRange(d), type: d.type }));

  function toMinutesRange(d) {
    return { start: toMinutes(d.start), end: toMinutes(d.end) };
  }

  const overlappingBlock = (slot) => {
    const { start: s, end: e } = slotRange(slot);
    return blockedRanges.find((r) => s < r.end && e > r.start);
  };

  // A documentId is the precise signal; if the citizen hasn't started a
  // formal document request yet, fall back to their most recent checklist
  // for this officer + service type so recommendations still use real data.
  let readiness = null;
  let doc = null;
  if (documentId) {
    doc = await Document.findById(documentId).select("checklist");
  } else if (documentType && citizenId) {
    doc = await Document.findOne({ citizenId, gnId, documentType })
      .sort("-createdAt")
      .select("checklist");
  }
  if (doc) {
    const required = doc.checklist.filter((c) => c.required);
    const submittedRequired = required.filter((c) => c.submitted);
    readiness =
      required.length === 0
        ? 100
        : Math.round((submittedRequired.length / required.length) * 100);
  }

  let priorPriority = false;
  if (citizenId) {
    const priorReschedule = await Appointment.findOne({
      citizenId,
      gnId,
      "rescheduleHistory.0": { $exists: true },
    });
    priorPriority = !!priorReschedule;
  }

  const candidates = [];
  const excludedSlots = [];

  ALL_SLOTS.forEach((slot, index) => {
    if (bookedSlots.has(slot)) return; // already booked, not "open"

    const blocked = overlappingBlock(slot);
    if (blocked) {
      excludedSlots.push({ slot, reason: `Officer is on ${blocked.type} duty during this window` });
      return;
    }

    const workloadScore = Math.max(0, 40 - bookedCountForDay * 4);
    const readinessScore = readiness !== null ? Math.round((readiness / 100) * 30) : 15;
    const priorityScore = priorPriority ? 20 : 10;
    const earlinessScore = Math.max(0, 10 - index);
    const score = workloadScore + readinessScore + priorityScore + earlinessScore;

    const reasonParts = [
      bookedCountForDay <= 2
        ? "officer has a light schedule that day"
        : bookedCountForDay <= 5
        ? "officer has a moderate schedule that day"
        : "officer has a busy schedule that day",
    ];
    if (readiness !== null) reasonParts.push(`your documents are ${readiness}% ready`);
    if (priorPriority) reasonParts.push("prioritized due to a previous reschedule");
    if (index === 0) reasonParts.push("earliest available slot");

    candidates.push({
      slot,
      score,
      breakdown: { workloadScore, readinessScore, priorityScore, earlinessScore },
      reason: reasonParts.join("; "),
    });
  });

  candidates.sort((a, b) => b.score - a.score);

  return {
    date,
    bookedCountForDay,
    recommended: candidates.slice(0, 3),
    allOpenSlots: candidates,
    excludedSlots,
  };
};

module.exports = { recommendSlots, ALL_SLOTS };
