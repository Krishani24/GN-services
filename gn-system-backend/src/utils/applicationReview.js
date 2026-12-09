const { deriveExpectedType } = require("../services/ocrVerification.service");
const { applicantNicLabel } = require("./applicantNic");

const normalizeNic = (value) => String(value || "").replace(/[\s-]/g, "").toUpperCase();
const hasVerifiedNic = (citizen) => Boolean(
  citizen?.nicVerification?.verifiedAt &&
  normalizeNic(citizen.nicVerification.verifiedNic) === normalizeNic(citizen.nic)
);
const hasForeignNicUpload = (document, citizen) => (document.uploadedFiles || []).some((file) => {
  const verification = file.documentVerification;
  const verifiedAt = citizen?.nicVerification?.verifiedAt && new Date(citizen.nicVerification.verifiedAt).getTime();
  const checkedAt = verification?.checkedAt && new Date(verification.checkedAt).getTime();
  const numberConcern = verification?.extractedIdNumber &&
    normalizeNic(verification.extractedIdNumber) !== normalizeNic(citizen?.nic);
  const nameConcern = verification?.nameMatch?.flag === "mismatch" && verification.nameMatch.source === "label";
  const typeConcern = verification?.typeMatch === false || file.aiValidation?.documentTypeMatch === false;
  const duplicateConcern = file.aiValidation?.duplicateMatch === true;
  return deriveExpectedType(file.fieldName) === "nic" && !file.rejectionReason &&
    (numberConcern || nameConcern || typeConcern || duplicateConcern) &&
    (!hasVerifiedNic(citizen) || !verifiedAt || !checkedAt || verifiedAt <= checkedAt);
});
const getNicVerification = (citizen, document) => ({
  status: hasForeignNicUpload(document, citizen) ? "pending" : hasVerifiedNic(citizen) ? "verified" : "pending",
  verifiedAt: hasVerifiedNic(citizen) ? citizen.nicVerification.verifiedAt : null,
});
const missingReviewDocuments = (document, citizen) => (document.checklist || [])
  .filter((item) => {
    if (!item.required) return false;
    if (hasVerifiedNic(citizen) && deriveExpectedType(item.item) === "nic" && !hasForeignNicUpload(document, citizen)) return false;
    const files = (document.uploadedFiles || []).filter((file) => file.fieldName === item.item && !file.rejectionReason);
    // NIC image recognition is advisory. The officer's original-card check is
    // the gate for identity, so a false OCR classification must not make an
    // uploaded NIC permanently incomplete.
    const invalid = !applicantNicLabel(item.item) && files.some((file) =>
      file.aiValidation?.documentTypeMatch === false ||
      file.aiValidation?.isValid === false ||
      file.documentVerification?.typeMatch === false);
    return !item.submitted || invalid;
  })
  .map((item) => item.item);

module.exports = { normalizeNic, hasVerifiedNic, hasForeignNicUpload, getNicVerification, missingReviewDocuments };
