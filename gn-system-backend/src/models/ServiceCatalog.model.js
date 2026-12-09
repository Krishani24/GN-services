const mongoose = require('mongoose');

const serviceCatalogSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, immutable: true },
  category: { type: String, required: true },
  documentType: { type: String, required: true, unique: true },
  translations: {
    en: { name: { type: String, required: true }, description: String, gnRole: String },
    si: { name: String, description: String, gnRole: String },
    ta: { name: String, description: String, gnRole: String },
  },
  checklist: [{ label: { type: String, required: true }, required: { type: Boolean, default: false } }],
  fee: mongoose.Schema.Types.Mixed,
  sourceUrl: String,
  finalAuthority: String,
  issuesGnCertificate: { type: Boolean, default: true },
  active: { type: Boolean, default: true },
  sortOrder: { type: Number, default: 100 },
}, { timestamps: true });

module.exports = mongoose.model('ServiceCatalog', serviceCatalogSchema);
