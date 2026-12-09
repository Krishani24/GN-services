/**
 * @swagger
 * /broadcast:
 *   post:
 *     tags: [Broadcast]
 *     summary: Officer sends a division-wide announcement
 *     description: Pushed in real time via Socket.io to every citizen in the officer's division room.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [title, message]
 *             properties:
 *               title: { type: string }
 *               message: { type: string }
 *               type: { type: string, default: general }
 *               expiresAt: { type: string, format: date-time, nullable: true }
 *     responses:
 *       201:
 *         description: Broadcast sent
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 message: { type: string, example: "Broadcast sent to 42 citizens" }
 *                 data: { $ref: '#/components/schemas/Broadcast' }
 *       404:
 *         description: GN not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /broadcast/mine:
 *   get:
 *     tags: [Broadcast]
 *     summary: Citizen lists active (non-expired) broadcasts for their division
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Broadcasts, newest first, max 50
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data: { type: array, items: { $ref: '#/components/schemas/Broadcast' } }
 *
 * /broadcast/{broadcastId}/read:
 *   patch:
 *     tags: [Broadcast]
 *     summary: Citizen marks a broadcast as read
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: broadcastId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Marked as read
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties: { success: { type: boolean, example: true }, message: { type: string } }
 *
 * /broadcast/history:
 *   get:
 *     tags: [Broadcast]
 *     summary: Officer views their own broadcast history
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Broadcasts sent by this officer, newest first
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data: { type: array, items: { $ref: '#/components/schemas/Broadcast' } }
 */
