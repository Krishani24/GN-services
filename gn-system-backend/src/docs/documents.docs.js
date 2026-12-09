/**
 * @swagger
 * /documents/public-key:
 *   get:
 *     tags: [Documents]
 *     summary: Get the system's certificate-signing public key (PEM)
 *     description: Public, no auth — enables fully offline certificate verification.
 *     security: []
 *     responses:
 *       200:
 *         description: PEM-encoded RSA public key
 *         content:
 *           text/plain:
 *             schema: { type: string }
 *
 * /documents/verify-certificate:
 *   post:
 *     tags: [Documents]
 *     summary: Verify a certificate's digital signature
 *     description: Verifies the payload+signature pair embedded in a certificate's QR code (RSA-2048/SHA-256). Public, no auth.
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [payload, signature]
 *             properties:
 *               payload: { type: string }
 *               signature: { type: string }
 *     responses:
 *       200:
 *         description: Verification result
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data: { type: object, properties: { valid: { type: boolean } } }
 *       400:
 *         description: payload and signature are required
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /documents/checklist/{documentType}:
 *   get:
 *     tags: [Documents]
 *     summary: Get the dynamic required-document checklist for a document type
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: documentType
 *         required: true
 *         schema:
 *           type: string
 *           enum: [birth_certificate, character_certificate, income_certificate, residence_certificate, marriage_certificate, death_certificate, land_certificate]
 *     responses:
 *       200:
 *         description: Checklist items
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 title: { type: string, example: "Birth Certificate (උප්පැන්නය)" }
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties: { label: { type: string }, required: { type: boolean } }
 *       404:
 *         description: Unknown document type
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /documents:
 *   post:
 *     tags: [Documents]
 *     summary: Create a new draft document application
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [documentType]
 *             properties:
 *               documentType: { type: string, example: birth_certificate }
 *               appointmentId: { type: string, nullable: true }
 *               gnId: { type: string, description: "Defaults to the citizen's assigned officer if omitted" }
 *     responses:
 *       201:
 *         description: Draft application created with its checklist
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties: { success: { type: boolean, example: true }, data: { $ref: '#/components/schemas/DocumentApplication' } }
 *       400:
 *         description: Unknown document type
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       404:
 *         description: Citizen profile not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /documents/mine:
 *   get:
 *     tags: [Documents]
 *     summary: List the authenticated citizen's own document applications
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Applications with computed readiness/band attached
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data: { type: array, items: { $ref: '#/components/schemas/DocumentApplication' } }
 *
 * /documents/gn:
 *   get:
 *     tags: [Documents]
 *     summary: List document applications submitted to the authenticated officer for review
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Applications (citizen name/NIC populated) with computed readiness/band attached
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data: { type: array, items: { $ref: '#/components/schemas/DocumentApplication' } }
 *
 * /documents/upload-validate:
 *   post:
 *     tags: [Documents]
 *     summary: Upload a supporting file for a draft application (AI validation + authenticity triage + OCR verification)
 *     description: >
 *       Runs three independent, advisory-only checks on the uploaded file: Claude-vision document-content
 *       validation, Claude-vision tampering/authenticity triage, and OCR-based document-type + name-match
 *       verification (see the Python `ocr-service`). None of these block the upload — they only annotate it.
 *       Also recomputes and returns the application's readiness band.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [documentFile, documentId, fieldName]
 *             properties:
 *               documentFile:
 *                 type: string
 *                 format: binary
 *                 description: "JPEG, PNG, or PDF, max 5MB"
 *               documentId: { type: string, description: "The draft DocumentApplication this file belongs to" }
 *               fieldName: { type: string, description: "Checklist item label/key this file satisfies, e.g. nic_copy", example: nic_copy }
 *     responses:
 *       200:
 *         description: File attached, with validation results and updated readiness
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   properties:
 *                     file: { $ref: '#/components/schemas/UploadedFile' }
 *                     validationResult:
 *                       type: object
 *                       properties:
 *                         isValid: { type: boolean }
 *                         confidence: { type: number }
 *                         issues: { type: array, items: { type: string } }
 *                     readiness: { type: integer, example: 60 }
 *                     band: { type: string, enum: [Ready, "Almost Ready", Incomplete] }
 *       400:
 *         description: No file uploaded, application is not a draft, or disallowed file type
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       403:
 *         description: Not authorized to access this document
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       404:
 *         description: Document not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /documents/{documentId}/submit:
 *   patch:
 *     tags: [Documents]
 *     summary: Submit a draft application for officer review
 *     description: Rejected if any required checklist item is still unsubmitted. Emits document:submitted to the officer's room.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: documentId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Application submitted
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties: { success: { type: boolean, example: true }, data: { $ref: '#/components/schemas/DocumentApplication' } }
 *       400:
 *         description: Not a draft, or required documents still missing
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       404:
 *         description: Document not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /documents/{documentId}/review:
 *   patch:
 *     tags: [Documents]
 *     summary: Officer approves or rejects a submitted application
 *     description: Emails and socket-notifies the citizen of the decision.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: documentId
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [status]
 *             properties:
 *               status: { type: string, enum: [approved, rejected] }
 *               rejectionReason: { type: string, description: "Required when status is 'rejected'" }
 *     responses:
 *       200:
 *         description: Application updated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties: { success: { type: boolean, example: true }, data: { $ref: '#/components/schemas/DocumentApplication' } }
 *       400:
 *         description: Invalid status, or missing rejection reason
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       404:
 *         description: Document not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /documents/{documentId}/files/{fileId}/download:
 *   get:
 *     tags: [Documents]
 *     summary: Preview or download one uploaded supporting file
 *     description: Decrypts only after document-specific authorization. Only the owning citizen, the assigned officer, or an admin may access it; the default disposition is attachment.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: documentId
 *         required: true
 *         schema: { type: string }
 *       - in: path
 *         name: fileId
 *         required: true
 *         schema: { type: string }
 *       - in: query
 *         name: disposition
 *         required: false
 *         description: Set to inline to preview; omit or use attachment to download.
 *         schema: { type: string, enum: [inline, attachment], default: attachment }
 *     responses:
 *       200:
 *         description: Binary file stream
 *         content:
 *           application/octet-stream:
 *             schema: { type: string, format: binary }
 *       403:
 *         description: Not authorized to access this document
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       404:
 *         description: Document or file not found, or file no longer available on disk
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       422:
 *         description: Encrypted file authentication failed; no document bytes were returned
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /documents/{documentId}/certificate:
 *   get:
 *     tags: [Documents]
 *     summary: Download the signed certificate PDF for an approved application
 *     description: Generates and caches certificate metadata (number + RSA-2048/SHA-256 signature + verification QR) on first request.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: documentId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Signed PDF certificate
 *         content:
 *           application/pdf:
 *             schema: { type: string, format: binary }
 *       400:
 *         description: Application is not yet approved
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       403:
 *         description: Not authorized to access this document
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       404:
 *         description: Document not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 */
