const mongoose = require("mongoose");

// A hash may be claimed by one citizen only. MongoDB's unique _id makes
// simultaneous uploads of the same original NIC bytes atomic.
const identityFileClaimSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  citizenId: { type: mongoose.Schema.Types.ObjectId, ref: "Citizen", required: true },
}, { timestamps: true, collection: "identity_file_claims" });

module.exports = mongoose.model("IdentityFileClaim", identityFileClaimSchema);
