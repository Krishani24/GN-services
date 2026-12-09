/**
 * @swagger
 * /qr/generate/{appointmentId}:
 *   get:
 *     tags: [QR]
 *     summary: Citizen (re)generates the QR check-in code for their own appointment
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: appointmentId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: QR code generated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   properties:
 *                     qrCode: { type: string, description: "Base64 data URL" }
 *                     qrToken: { type: string }
 *       403:
 *         description: Forbidden — appointment does not belong to the requesting citizen
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       404:
 *         description: Appointment or citizen profile not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /qr/scan:
 *   post:
 *     tags: [QR]
 *     summary: Officer scans a citizen's QR code to check them in
 *     description: Marks the appointment in_progress, records who scanned it, and emits qr:scanned to the officer's own device room.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [qrToken]
 *             properties: { qrToken: { type: string } }
 *     responses:
 *       200:
 *         description: Verified — citizen + appointment details for check-in
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 message: { type: string }
 *                 data:
 *                   type: object
 *                   properties:
 *                     appointmentId: { type: string }
 *                     citizen:
 *                       type: object
 *                       properties:
 *                         name: { type: string }
 *                         nic: { type: string }
 *                         phone: { type: string }
 *                         address: { type: string }
 *                         divisionId: { type: string }
 *                     documentType: { type: string }
 *                     timeSlot: { type: string }
 *       404:
 *         description: Invalid/expired QR code, or GN profile not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 */
