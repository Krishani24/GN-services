/**
 * Dynamic document checklist generator.
 * Returns the list of required items a citizen must bring
 * based on the type of service they are requesting.
 */

const CHECKLISTS = {
  birth_certificate: {
    title: "Birth Certificate (උප්පැන්නය)",
    items: [
      { label: "Original Birth Certificate (if re-issuing)", required: false },
      { label: "National Identity Card (NIC) of parent/guardian", required: true },
      { label: "Hospital discharge letter or midwife letter", required: true },
      { label: "Parents' Marriage Certificate", required: true },
      { label: "Completed application form (GN-BC-01)", required: true },
      { label: "Two passport-size photographs", required: true },
    ],
  },

  character_certificate: {
    title: "Character Certificate (චරිත සහතිකය)",
    items: [
      { label: "National Identity Card (NIC) - Original + Photocopy", required: true },
      { label: "Completed application form (GN-CC-01)", required: true },
      { label: "Two passport-size photographs", required: true },
      { label: "Proof of residence (utility bill or lease agreement)", required: true },
      { label: "Police clearance report (if applicable)", required: false },
    ],
  },

  income_certificate: {
    title: "Income Certificate (ආදායම් සහතිකය)",
    items: [
      { label: "National Identity Card (NIC) - Original + Photocopy", required: true },
      { label: "Completed application form (GN-IC-01)", required: true },
      { label: "Salary slip or employer letter (if employed)", required: false },
      { label: "Bank statement (last 3 months)", required: false },
      { label: "Samurdhi card or any social welfare document (if applicable)", required: false },
      { label: "Two passport-size photographs", required: true },
    ],
  },

  residence_certificate: {
    title: "Residence Certificate (පදිංචි සහතිකය)",
    items: [
      { label: "National Identity Card (NIC) - Original + Photocopy", required: true },
      { label: "Completed application form (GN-RC-01)", required: true },
      { label: "Electricity bill or water bill showing current address", required: true },
      { label: "House deed or rental agreement", required: true },
      { label: "Two passport-size photographs", required: true },
    ],
  },

  marriage_certificate: {
    title: "Marriage Certificate (විවාහ සහතිකය)",
    items: [
      { label: "NICs of both bride and groom - Originals + Photocopies", required: true },
      { label: "Birth certificates of both parties", required: true },
      { label: "Completed marriage registration form (GN-MC-01)", required: true },
      { label: "Two witnesses with valid NICs", required: true },
      { label: "Previous marriage dissolution documents (if applicable)", required: false },
      { label: "Four passport-size photographs (2 each)", required: true },
    ],
  },

  death_certificate: {
    title: "Death Certificate (මරණ සහතිකය)",
    items: [
      { label: "Hospital death report / Doctor's death certificate", required: true },
      { label: "NIC of the deceased (if available)", required: false },
      { label: "NIC of the reporting family member", required: true },
      { label: "Completed application form (GN-DC-01)", required: true },
      { label: "Relationship proof to deceased (birth/marriage certificate)", required: true },
    ],
  },

  land_certificate: {
    title: "Land Ownership Certificate (ඉඩම් සහතිකය)",
    items: [
      { label: "National Identity Card (NIC) - Original + Photocopy", required: true },
      { label: "Original land deed (certified copy)", required: true },
      { label: "Survey plan of the land", required: true },
      { label: "Completed application form (GN-LC-01)", required: true },
      { label: "Tax receipts / local authority payments", required: true },
      { label: "Two passport-size photographs", required: true },
    ],
  },

  other: {
    title: "General Request",
    items: [
      { label: "National Identity Card (NIC) - Original + Photocopy", required: true },
      { label: "Completed application form", required: true },
      { label: "Two passport-size photographs", required: true },
      { label: "Supporting documents as advised by GN officer", required: false },
    ],
  },
};

/**
 * Get checklist for a document type
 * @param {string} documentType
 * @returns {{ title: string, items: Array } | null}
 */
// The citizen-facing "apply for service" wizard uses short slugs
// (residence, character, income, land, family, business) while the
// checklist bank above uses the full certificate names. Map between them
// so lookups from either side resolve correctly.
const TYPE_ALIASES = {
  residence: "residence_certificate",
  character: "character_certificate",
  income: "income_certificate",
  land: "land_certificate",
  family: "marriage_certificate",
  business: "other",
};

const getDocumentChecklist = (documentType) => {
  const key = CHECKLISTS[documentType] ? documentType : TYPE_ALIASES[documentType];
  return CHECKLISTS[key] || null;
};

/**
 * Get all available document types
 */
const getAllDocumentTypes = () => {
  return Object.entries(CHECKLISTS).map(([key, val]) => ({
    key,
    title: val.title,
  }));
};

module.exports = { getDocumentChecklist, getAllDocumentTypes };
