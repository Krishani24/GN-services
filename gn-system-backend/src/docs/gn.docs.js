/**
 * @swagger
 * /gn:
 *   get:
 *     tags: [GN]
 *     summary: List all GN officers/divisions (public — used by citizen registration)
 *     security: []
 *     responses:
 *       200:
 *         description: List of officers
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       _id: { type: string }
 *                       name: { type: string }
 *                       divisionName: { type: string }
 *                       divisionId: { type: string }
 *                       gnCode: { type: string }
 *                       phone: { type: string }
 *
 * /gn/{gnId}/status:
 *   get:
 *     tags: [GN]
 *     summary: Get a GN officer's current public availability status
 *     security: []
 *     parameters:
 *       - in: path
 *         name: gnId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Officer status
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   properties:
 *                     name: { type: string }
 *                     divisionName: { type: string }
 *                     status: { type: string, enum: [available, away, offline] }
 *                     lastStatusChange: { type: string, format: date-time }
 *       404:
 *         description: GN not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /gn/dashboard:
 *   get:
 *     tags: [GN]
 *     summary: GN officer dashboard (profile + computed workload)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Officer record merged with a live workload snapshot
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   allOf:
 *                     - $ref: '#/components/schemas/GN'
 *                     - type: object
 *                       properties: { workload: { $ref: '#/components/schemas/Workload' } }
 *       404:
 *         description: GN not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /gn/profile:
 *   get:
 *     tags: [GN]
 *     summary: Get the authenticated officer's own profile
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Officer profile
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties: { success: { type: boolean, example: true }, data: { $ref: '#/components/schemas/GN' } }
 *       404:
 *         description: GN profile not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *   patch:
 *     tags: [GN]
 *     summary: Update the authenticated officer's editable profile fields (name, phone)
 *     description: gnCode/divisionId/divisionName are admin-controlled and not editable here.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name: { type: string }
 *               phone: { type: string }
 *     responses:
 *       200:
 *         description: Updated profile
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties: { success: { type: boolean, example: true }, data: { $ref: '#/components/schemas/GN' } }
 *
 * /gn/status:
 *   patch:
 *     tags: [GN]
 *     summary: Toggle the officer's own availability status
 *     description: Broadcasts gn:status_updated via Socket.io to the division room.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [status]
 *             properties:
 *               status: { type: string, enum: [available, away, offline] }
 *     responses:
 *       200:
 *         description: Status updated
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
 *                     status: { type: string }
 *                     lastStatusChange: { type: string, format: date-time }
 *
 * /gn/citizens:
 *   get:
 *     tags: [GN]
 *     summary: List citizens registered under the authenticated officer's division
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Citizens list
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data: { type: array, items: { $ref: '#/components/schemas/Citizen' } }
 *
 * /gn/workload:
 *   get:
 *     tags: [GN]
 *     summary: Get the authenticated officer's current workload band
 *     description: "score = today's active appointments + documents awaiting review. band: LOW <=3, MED 4-8, HIGH >8."
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Workload snapshot
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties: { success: { type: boolean, example: true }, data: { $ref: '#/components/schemas/Workload' } }
 *
 * /gn/duty-schedule:
 *   get:
 *     tags: [GN]
 *     summary: Get the authenticated officer's weekly duty schedule
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Duty schedule entries
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data: { type: array, items: { $ref: '#/components/schemas/DutyScheduleEntry' } }
 *   patch:
 *     tags: [GN]
 *     summary: Replace the authenticated officer's weekly duty schedule
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [dutySchedule]
 *             properties:
 *               dutySchedule: { type: array, items: { $ref: '#/components/schemas/DutyScheduleEntry' } }
 *     responses:
 *       200:
 *         description: Updated schedule
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data: { type: array, items: { $ref: '#/components/schemas/DutyScheduleEntry' } }
 *       400:
 *         description: dutySchedule must be an array, or an entry is invalid
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 */
