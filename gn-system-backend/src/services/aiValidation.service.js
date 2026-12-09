const Anthropic = require("@anthropic-ai/sdk");
const fs = require("fs");
const path = require("path");

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

/**
 * Validates a citizen's uploaded document using Claude Vision.
 * Checks if the document appears genuine and readable.
 */
exports.validateDocumentWithAI = async (filePath, mimeType, fieldName) => {
  try {
    // Read file and convert to base64
    const fileBuffer = fs.readFileSync(filePath);
    const base64Data = fileBuffer.toString("base64");

    // Only image types can be vision-validated
    const isImage = ["image/jpeg", "image/png"].includes(mimeType);

    if (!isImage) {
      // PDFs cannot be classified by the image validator; keep them for manual review.
      return {
        isValid: null,
        documentTypeMatch: null,
        confidence: null,
        issues: ["PDF validation requires manual review"],
        note: "PDF validation requires manual review",
      };
    }

    const prompt = `You are a document verification assistant for Sri Lanka's Grama Niladhari e-service system.

A citizen has uploaded a photo of their "${fieldName}" document.

Please analyze this document image and answer:
1. Is this a clear, readable document photo? (not blurry, not cut off)
2. Does it appear to be a genuine official Sri Lankan government document?
3. Does the content actually match the requested checklist item "${fieldName}"? A selfie, unrelated image, or different document is not a match.
4. Are there any obvious problems (e.g. expired date visible, wrong document type, heavily damaged)?
Set documentTypeMatch to true only when the requested item is identifiable, false when it is a different item, and null when uncertain. Set isValid to true only when the image is readable and the requested document type matches.

Respond ONLY in this JSON format:
{
  "isValid": true/false,
  "documentTypeMatch": true/false/null,
  "confidence": 0.0 to 1.0,
  "issues": ["issue 1 if any", "issue 2 if any"],
  "summary": "One sentence summary"
}`;

    const response = await client.messages.create({
      model: "claude-sonnet-5",
      max_tokens: 300,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: {
                type: "base64",
                media_type: mimeType,
                data: base64Data,
              },
            },
            { type: "text", text: prompt },
          ],
        },
      ],
    });

    const text = response.content[0].text;
    const cleaned = text.replace(/```json|```/g, "").trim();
    const result = JSON.parse(cleaned);

    return {
      ...result,
      documentTypeMatch: result.documentTypeMatch === true
        ? true
        : result.documentTypeMatch === false
          ? false
          : null,
    };
  } catch (err) {
    console.error("AI validation error:", err.message);
    // Fail gracefully — don't block user if AI fails
    return {
      isValid: null,
      documentTypeMatch: null,
      confidence: null,
      issues: ["AI validation temporarily unavailable"],
      note: "Please ensure documents are clear and complete",
    };
  }
};

/**
 * Advisory-only tampering triage for an uploaded document image.
 * This does NOT certify a document as genuine — it only flags visible
 * signs of digital editing so a GN officer can review more closely.
 * Never used to block or auto-reject a submission.
 */
exports.checkAuthenticity = async (filePath, mimeType, fieldName) => {
  const isImage = ["image/jpeg", "image/png"].includes(mimeType);
  if (!isImage) {
    // PDFs aren't run through vision triage — leave for manual review.
    return { flag: "unchecked", reasons: [] };
  }

  try {
    const fileBuffer = fs.readFileSync(filePath);
    const base64Data = fileBuffer.toString("base64");

    const prompt = `You are assisting a Grama Niladhari (GN) officer in Sri Lanka by triaging an uploaded "${fieldName}" document image for visible signs of digital tampering.

Do NOT attempt to certify that this document is genuine or authentic — that determination is always made by the human officer. Your only job is to flag visible tampering signals, if any, such as:
- Mismatched fonts or text sizes
- Cloned or blurred regions
- Inconsistent lighting or shadows around text/photo areas
- Misaligned or warped text lines
- Compression artifacts concentrated in one area (suggesting local editing)
- Basic sanity issues: the image is not a legible document, is the wrong document type, or is a blank page/screenshot

If you see none of these signals, respond with a "clear" flag. Do not guess or speculate beyond what is visibly in the image.

Respond ONLY in this JSON format:
{
  "flag": "clear" or "suspicious",
  "reasons": ["short reason 1", "short reason 2"]
}`;

    const response = await client.messages.create({
      model: "claude-sonnet-5",
      max_tokens: 300,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: {
                type: "base64",
                media_type: mimeType,
                data: base64Data,
              },
            },
            { type: "text", text: prompt },
          ],
        },
      ],
    });

    const text = response.content[0].text;
    const cleaned = text.replace(/```json|```/g, "").trim();
    const result = JSON.parse(cleaned);

    return {
      flag: result.flag === "suspicious" ? "suspicious" : "clear",
      reasons: Array.isArray(result.reasons) ? result.reasons : [],
    };
  } catch (err) {
    console.error("Authenticity triage error:", err.message);
    // Fail safe — never block the upload because this check errored.
    return { flag: "unchecked", reasons: [] };
  }
};
