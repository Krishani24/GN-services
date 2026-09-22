const Citizen = require("../models/Citizen.model");
const Appointment = require("../models/Appointment.model");
const Document = require("../models/Document.model");
const { getChatReply } = require("../services/chatbot.service");

const MAX_HISTORY_MESSAGES = 12;

// Citizen: send a message to the AI assistant, grounded in their own
// appointments/documents so it can answer status questions accurately.
exports.sendMessage = async (req, res) => {
  try {
    const { message, history } = req.body;
    if (!message || !message.trim()) {
      return res.status(400).json({ success: false, message: "Message is required" });
    }

    const citizen = await Citizen.findOne({ userId: req.user._id }).populate(
      "gnId",
      "name divisionName"
    );
    if (!citizen) {
      return res.status(404).json({ success: false, message: "Citizen profile not found" });
    }

    const [appointments, documents] = await Promise.all([
      Appointment.find({ citizenId: citizen._id })
        .populate("gnId", "name divisionName")
        .sort("-appointmentDate")
        .limit(10),
      Document.find({ citizenId: citizen._id }).sort("-createdAt").limit(10),
    ]);

    const safeHistory = Array.isArray(history)
      ? history
          .filter((h) => h && typeof h.content === "string" && (h.role === "user" || h.role === "assistant"))
          .slice(-MAX_HISTORY_MESSAGES)
      : [];

    const reply = await getChatReply({
      message: message.trim(),
      history: safeHistory,
      citizen,
      appointments,
      documents,
    });

    res.json({ success: true, data: { reply } });
  } catch (err) {
    console.error("Chatbot error:", err.message);
    res.status(500).json({
      success: false,
      message: "The assistant is temporarily unavailable. Please try again shortly.",
    });
  }
};
