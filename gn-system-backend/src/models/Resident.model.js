const mongoose = require("mongoose");

const residentSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    nic: { type: String, required: true, trim: true },
    normalizedNic: { type: String, required: true, trim: true },
    gnId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "GN",
      index: true,
    },
    gnDivisionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "GNDivision",
      required: true,
      index: true,
    },
    phone: { type: String, trim: true },
    address: { type: String, trim: true },
  },
  { timestamps: true }
);

residentSchema.pre("validate", function (next) {
  if (this.nic) {
    this.nic = this.nic.trim();
    this.normalizedNic = this.nic.toUpperCase();
  }
  next();
});

residentSchema.index({ gnDivisionId: 1, normalizedNic: 1 }, { unique: true });

module.exports = mongoose.model("Resident", residentSchema);