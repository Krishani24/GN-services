const mongoose = require("mongoose");

// Reference table of real Sri Lankan GN divisions. Exists independently of
// whether any officer account has been created for a division yet — see
// GN.model.js's optional gnDivisionId link and Citizen.model.js's required one.
const gnDivisionSchema = new mongoose.Schema(
  {
    divisionCode: { type: String, required: true, unique: true, trim: true },
    divisionName: { type: String, required: true, trim: true, index: true },
    dsDivision: { type: String, trim: true },
    district: { type: String, trim: true, index: true },
    province: { type: String, trim: true, index: true },
    assignedOfficerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "GN",
      default: null,
      index: true,
    },
    // Polygon centroid (not a surveyed GN office location) from the Survey
    // Dept of Sri Lanka / HDX COD-AB-LKA admin4 boundaries, backfilled by
    // importGNDivisionCentroids.js. Optional/undefined until that script has
    // run, or for a division that didn't match a centroid row.
    centerLat: { type: Number },
    centerLon: { type: Number },
  },
  { timestamps: true }
);

gnDivisionSchema.index({ province: 1, district: 1 });

module.exports = mongoose.model("GNDivision", gnDivisionSchema);
