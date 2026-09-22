/**
 * Feature 1: Document Readiness Engine.
 * readiness = (submitted required items / total required items) * 100
 * band: 100 = Ready, 70-99 = Almost Ready, <70 = Incomplete
 * A checklist with no required items is trivially Ready (nothing blocks it).
 */
const computeReadiness = (checklist = []) => {
  const required = checklist.filter((c) => c.required);
  const submittedRequired = required.filter((c) => c.submitted);
  const readiness =
    required.length === 0
      ? 100
      : Math.round((submittedRequired.length / required.length) * 100);

  const band = readiness === 100 ? "Ready" : readiness >= 70 ? "Almost Ready" : "Incomplete";

  return { readiness, band };
};

module.exports = { computeReadiness };
