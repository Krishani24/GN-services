/**
 * @swagger
 * /queue/join:
 *   post:
 *     tags: [Queue]
 *     summary: Citizen joins the virtual queue for their appointment
 *     description: MongoDB-backed virtual queue — no Redis required. Recomputes and broadcasts positions to everyone in the officer's queue for that day.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [appointmentId]
 *             properties: { appointmentId: { type: string } }
 *     responses:
 *       200:
 *         description: Joined
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   properties:
 *                     position: { type: integer, example: 3 }
 *                     total: { type: integer }
 *                     avgServiceMinutes: { type: number }
 *                     estimatedWaitMinutes: { type: number }
 *       400:
 *         description: Appointment status does not allow joining the queue
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       404:
 *         description: Appointment not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       409:
 *         description: Already in queue for this appointment
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /queue/position/{appointmentId}:
 *   get:
 *     tags: [Queue]
 *     summary: Citizen checks their own current queue position
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: appointmentId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Position info (inQueue:false if not currently queued)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   properties:
 *                     inQueue: { type: boolean }
 *                     position: { type: integer }
 *                     total: { type: integer }
 *                     avgServiceMinutes: { type: number }
 *                     estimatedWaitMinutes: { type: number }
 *       404:
 *         description: Appointment not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /queue/status/{gnId}/{date}:
 *   get:
 *     tags: [Queue]
 *     summary: Get the full queue status for a GN officer on a given date
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: gnId
 *         required: true
 *         schema: { type: string }
 *       - in: path
 *         name: date
 *         required: true
 *         schema: { type: string, format: date }
 *     responses:
 *       200:
 *         description: Queue list with per-row estimated wait
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   properties:
 *                     total: { type: integer }
 *                     queue:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           _id: { type: string }
 *                           queuePosition: { type: integer }
 *                           queueEnteredAt: { type: string, format: date-time }
 *                           documentType: { type: string }
 *                           timeSlot: { type: string }
 *                           avgServiceMinutes: { type: number }
 *                           estimatedWaitMinutes: { type: number }
 *
 * /queue/next:
 *   post:
 *     tags: [Queue]
 *     summary: Officer calls the next person in queue
 *     description: Moves the longest-waiting queued appointment to in_progress and broadcasts queue:called to that citizen.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [gnId, date]
 *             properties:
 *               gnId: { type: string }
 *               date: { type: string, format: date }
 *     responses:
 *       200:
 *         description: Next person called, or queue empty
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 message: { type: string, example: "Queue is empty" }
 *                 data:
 *                   type: object
 *                   properties:
 *                     servedAppointmentId: { type: string }
 *                     remainingCount: { type: integer }
 */
