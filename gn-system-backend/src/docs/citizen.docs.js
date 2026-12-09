/**
 * @swagger
 * /citizen/profile:
 *   get:
 *     tags: [Citizen]
 *     summary: Get the authenticated citizen's own profile
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Citizen profile, with the assigned GN officer populated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data: { $ref: '#/components/schemas/Citizen' }
 *       403:
 *         description: Role not authorized (citizen only)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *   patch:
 *     tags: [Citizen]
 *     summary: Update the authenticated citizen's editable profile fields
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               phone: { type: string }
 *               address: { type: string }
 *               notificationPreferences:
 *                 type: object
 *                 properties: { email: { type: boolean } }
 *     responses:
 *       200:
 *         description: Updated profile
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data: { $ref: '#/components/schemas/Citizen' }
 */
