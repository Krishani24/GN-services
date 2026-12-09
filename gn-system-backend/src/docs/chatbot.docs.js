/**
 * @swagger
 * /chatbot/message:
 *   post:
 *     tags: [Chatbot]
 *     summary: Send a message to the citizen-facing AI assistant
 *     description: Grounded in the authenticated citizen's own recent appointments and documents so it can answer status questions accurately.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [message]
 *             properties:
 *               message: { type: string, example: "What's the status of my birth certificate application?" }
 *               history:
 *                 type: array
 *                 description: "Prior turns, most recent last. Only the last 12 are used."
 *                 items:
 *                   type: object
 *                   properties:
 *                     role: { type: string, enum: [user, assistant] }
 *                     content: { type: string }
 *     responses:
 *       200:
 *         description: Assistant reply
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   properties: { reply: { type: string } }
 *       400:
 *         description: Message is required
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       404:
 *         description: Citizen profile not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       500:
 *         description: Assistant temporarily unavailable
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 */
