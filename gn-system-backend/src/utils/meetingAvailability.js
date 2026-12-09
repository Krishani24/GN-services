const Appointment = require("../models/Appointment.model");
const GN = require("../models/GN.model");
const { ALL_SLOTS } = require("./recommendSlot");

const minutes = (value) => {
  const [hours, mins] = value.split(":").map(Number);
  return hours * 60 + mins;
};

const parseDay = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const day = new Date(value + "T00:00:00");
  const localDate = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
  return Number.isNaN(day.getTime()) || localDate !== value ? null : day;
};

async function availableMeetingSlots(gnId, date) {
  const day = parseDay(date);
  if (!day) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (day < today || day.getDay() === 0) return [];
  const gn = await GN.findById(gnId);
  if (!gn || gn.archivedAt) return [];
  const weekday = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"][day.getDay()];
  const schedule = (gn.dutySchedule || []).filter((entry) => entry.day === weekday);
  const office = schedule.filter((entry) => entry.type === "office");
  const blocked = schedule.filter((entry) => ["field", "leave", "meeting"].includes(entry.type));
  const end = new Date(day);
  end.setDate(end.getDate() + 1);
  const booked = await Appointment.find({
    gnId, appointmentDate: { $gte: day, $lt: end }, slotActive: true,
  }).select("timeSlot");
  const taken = new Set(booked.map((item) => item.timeSlot));
  return ALL_SLOTS.filter((slot) => {
    if (taken.has(slot)) return false;
    const [from, to] = slot.split(" - ").map(minutes);
    if (office.length && !office.some((entry) => from >= minutes(entry.start) && to <= minutes(entry.end))) return false;
    return !blocked.some((entry) => from < minutes(entry.end) && to > minutes(entry.start));
  });
}

module.exports = { availableMeetingSlots, parseDay };
