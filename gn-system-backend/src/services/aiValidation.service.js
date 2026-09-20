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
      // For PDFs, skip vision check — return a basic pass
      return {
        isValid: true,
        confidence: 0.7,
        issues: [],
        note: "PDF validation requires manual review",
      };
    }

    const prompt = `You are a document verification assistant for Sri Lanka's Grama Niladhari e-service system.

A citizen has uploaded a photo of their "${fieldName}" document.

Please analyze this document image and answer:
1. Is this a clear, readable document photo? (not blurry, not cut off)
2. Does it appear to be a genuine official Sri Lankan government document?
3. Are there any obvious problems (e.g. expired date visible, wrong document type, heavily damaged)?

Respond ONLY in this JSON format:
{
  "isValid": true/false,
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

    return result;
  } catch (err) {
    console.error("AI validation error:", err.message);
    // Fail gracefully — don't block user if AI fails
    return {
      isValid: null,
      confidence: null,
      issues: ["AI validation temporarily unavailable"],
      note: "Please ensure documents are clear and complete",
    };
  }
};
