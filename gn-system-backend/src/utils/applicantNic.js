const APPLICANT_NIC_LABEL = "Applicant National Identity Card (NIC)";
const OTHER_PERSON = /parent|guardian|deceased|bride|groom|witness|reporting family member|both parties|both bride|application|form|receipt/i;
const NIC_LABEL = /\bnic\b|national\s+(identity|id)|identity\s+card|\bid\s+card\b/i;

const applicantNicLabel = (label) => NIC_LABEL.test(String(label || "")) && !OTHER_PERSON.test(String(label || ""));
const withApplicantNic = (items = []) => {
  if (items.some((item) => applicantNicLabel(item.label || item.item))) return items;
  return [{ label: APPLICANT_NIC_LABEL, required: true }, ...items];
};
const ensureApplicantNicChecklist = (document) => {
  if ((document.checklist || []).some((item) => applicantNicLabel(item.item))) return;
  document.checklist.unshift({ item: APPLICANT_NIC_LABEL, required: true, submitted: false });
};
const applicantNicItem = (document) => (document.checklist || []).find((item) => applicantNicLabel(item.item));
const applicantNicFile = (document) => {
  const item = applicantNicItem(document);
  return item && (document.uploadedFiles || []).filter((file) => file.fieldName === item.item && !file.rejectionReason).at(-1);
};
const applicantNicIssue = (document, citizen) => {
  const file = applicantNicFile(document);
  if (!file) return "Upload your own NIC before continuing.";
  return null;
};

module.exports = {
  APPLICANT_NIC_LABEL, applicantNicLabel, withApplicantNic,
  ensureApplicantNicChecklist, applicantNicItem, applicantNicFile, applicantNicIssue,
};
