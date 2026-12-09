// ── services/ocrVerification.service.js ──────────────────────────────────
// Advisory-only OCR document-type + account-holder name-match check, calling
// the separately-running Python OCR microservice (ocr-service/). Mirrors the
// fail-open pattern of checkAuthenticity in aiValidation.service.js — this
// must never throw, and a down/slow/erroring OCR service must never block an
// upload. Results are purely informational for the GN officer's review.
const fs = require("fs");
const { distance } = require("fastest-levenshtein");

const OCR_SERVICE_URL = process.env.OCR_SERVICE_URL || "http://localhost:8008";

// Map an uploaded field's label to the OCR service's expected document type.
exports.deriveExpectedType = (fieldName) => {
  const label = String(fieldName || "").toLowerCase();
  if (/\bnic\b|national\s+identity|national\s+id|identity\s+card|\bid\s+card\b/.test(label)) return "nic";
  if (label.includes("birth certificate")) return "birth_certificate";
  return "other";
};

// Normalized Levenshtein similarity in [0, 1]; 1 = identical.
const nameSimilarity = (a, b) => {
  const left = String(a || "").toLowerCase().trim();
  const right = String(b || "").toLowerCase().trim();
  if (!left || !right) return 0;
  const maxLen = Math.max(left.length, right.length);
  if (maxLen === 0) return 1;
  return 1 - distance(left, right) / maxLen;
};

const scoreToFlag = (score) => {
  if (score >= 0.8) return "match";
  if (score >= 0.5) return "partial";
  return "mismatch";
};

// Calls the OCR microservice for a given file + expectedType, then (if it
// succeeded and returned a name) fuzzy-matches against the citizen's own
// fullName. Never throws — any failure degrades to {status: "unchecked"}.
exports.verifyDocumentImage = async ({ filePath, expectedType, citizenFullName, citizenNic }) => {
  if (expectedType === "other") {
    return { status: "unchecked", reason: "Not an OCR-checked document type" };
  }

  try {
    const fileBuffer = fs.readFileSync(filePath);
    const form = new FormData();
    form.append("file", new Blob([fileBuffer]), require("path").basename(filePath));
    form.append("expectedType", expectedType);

    const response = await fetch(`${OCR_SERVICE_URL}/analyze-document`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      return { status: "unchecked", reason: "OCR service unavailable" };
    }

    const result = await response.json();
    if (!result.success) {
      return { status: "unchecked", reason: result.message || "OCR analysis unsuccessful" };
    }

    const extractedName = result.extractedFields && result.extractedFields.name;
    let nameMatch = { score: null, flag: null, source: result.extractedFields?.nameSource || null };
    if (extractedName) {
      const score = nameSimilarity(extractedName, citizenFullName);
      nameMatch = { score, flag: scoreToFlag(score), source: result.extractedFields?.nameSource || null };
    }

    const normalizeNic = (value) => String(value || "").replace(/[\s-]/g, "").toUpperCase();
    const candidates = result.extractedFields?.idNumberCandidates ||
      (result.extractedFields?.idNumber ? [result.extractedFields.idNumber] : []);
    const matchedCandidate = candidates.find((number) => normalizeNic(number) === normalizeNic(citizenNic));

    return {
      status: "checked",
      detectedType: result.detectedType,
      typeMatch: result.typeMatch === true ? true : result.typeMatch === false ? false : null,
      extractedIdNumber: matchedCandidate || candidates[0] || null,
      nameMatch,
    };
  } catch (err) {
    console.error("OCR verification error:", err.message);
    return { status: "unchecked", reason: "OCR service unavailable" };
  }
};
