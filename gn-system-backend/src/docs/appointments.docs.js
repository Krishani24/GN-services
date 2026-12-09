/**
 * @swagger
 * /appointments/slots:
 *   get:
 *     tags: [Appointments]
 *     summary: Get available and booked time slots for a GN officer on a date
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: query
 *         name: gnId
 *         required: true
 *         schema: { type: string }
 *       - in: query
 *         name: date
 *         required: true
 *         schema: { type: string, format: date }
 *     responses:
 *       200:
 *         description: Available vs booked slots
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   properties:
 *                     available: { type: array, items: { type: string }, example: ["09:00 - 09:30", "09:30 - 10:00"] }
 *                     booked: { type: array, items: { type: string } }
 *
 * /appointments/recommend-slot:
 *   get:
 *     tags: [Appointments]
 *     summary: Get ranked, explainable slot recommendations (Smart Appointment Recommendation)
 *     description: >
 *       Scores open slots (excluding officer field-duty/leave windows) by officer workload (40pts),
 *       document readiness (30pts), a rule-based priority signal (20pts), and slot earliness (10pts).
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: query
 *         name: gnId
 *         required: true
 *         schema: { type: string }
 *       - in: query
 *         name: date
 *         required: true
 *         schema: { type: string, format: date }
 *       - in: query
 *         name: documentId
 *         required: false
 *         schema: { type: string }
 *         description: Precise readiness signal; takes priority over documentType if both given
 *       - in: query
 *         name: documentType
 *         required: false
 *         schema: { type: string }
 *         description: Fallback readiness signal — looks up the citizen's most recent application of this type with this officer
 *     responses:
 *       200:
 *         description: Ranked recommendations
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   properties:
 *                     date: { type: string, format: date }
 *                     bookedCountForDay: { type: integer }
 *                     recommended: { type: array, items: { $ref: '#/components/schemas/SlotRecommendation' }, description: "Top 3" }
 *                     allOpenSlots: { type: array, items: { $ref: '#/components/schemas/SlotRecommendation' } }
 *                     excludedSlots:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties: { slot: { type: string }, reason: { type: string } }
 *       400:
 *         description: gnId and date are required
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       404:
 *         description: Citizen profile not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /appointments:
 *   post:
 *     tags: [Appointments]
 *     summary: Book an appointment
 *     description: Generates a QR check-in token, notifies the officer by socket + email, and confirms the citizen by email.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [gnId, documentType, appointmentDate, timeSlot]
 *             properties:
 *               gnId: { type: string }
 *               documentType: { type: string, example: birth_certificate }
 *               appointmentDate: { type: string, format: date }
 *               timeSlot: { type: string, example: "09:00 - 09:30" }
 *     responses:
 *       201:
 *         description: Appointment booked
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
 *                     appointment: { $ref: '#/components/schemas/Appointment' }
 *                     qrCode: { type: string, description: "Base64 data URL" }
 *       404:
 *         description: Citizen profile not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       409:
 *         description: Time slot already booked
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /appointments/mine:
 *   get:
 *     tags: [Appointments]
 *     summary: List the authenticated citizen's own appointments
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Appointments (officer name/division/phone populated)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data: { type: array, items: { $ref: '#/components/schemas/Appointment' } }
 *
 * /appointments/{appointmentId}:
 *   delete:
 *     tags: [Appointments]
 *     summary: Cancel an appointment (citizen)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: appointmentId
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties: { reason: { type: string } }
 *     responses:
 *       200:
 *         description: Cancelled
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties: { success: { type: boolean, example: true }, message: { type: string } }
 *       404:
 *         description: Not found or cannot be cancelled
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /appointments/gn:
 *   get:
 *     tags: [Appointments]
 *     summary: List the authenticated officer's appointments for a given date
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: query
 *         name: date
 *         required: true
 *         schema: { type: string, format: date }
 *     responses:
 *       200:
 *         description: Appointments (citizen name/NIC/phone/address populated)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data: { type: array, items: { $ref: '#/components/schemas/Appointment' } }
 *
 * /appointments/{appointmentId}/status:
 *   patch:
 *     tags: [Appointments]
 *     summary: Officer updates an appointment's status
 *     description: Cannot change status of an appointment already completed/cancelled. Emails + socket-notifies the citizen.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: appointmentId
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
 *               status: { type: string, enum: [pending, confirmed, in_progress, completed, cancelled] }
 *               notes: { type: string }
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
 *                 data: { $ref: '#/components/schemas/Appointment' }
 *       400:
 *         description: Invalid status value
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       404:
 *         description: Appointment or GN profile not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       409:
 *         description: Already completed/cancelled
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /appointments/{appointmentId}/reject:
 *   patch:
 *     tags: [Appointments]
 *     summary: Officer rejects a pending appointment with a required reason
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: appointmentId
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [reason]
 *             properties: { reason: { type: string } }
 *     responses:
 *       200:
 *         description: Rejected
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 message: { type: string }
 *                 data: { $ref: '#/components/schemas/Appointment' }
 *       400:
 *         description: Reason is required
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       404:
 *         description: Not found or not pending
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /appointments/{appointmentId}/reschedule:
 *   patch:
 *     tags: [Appointments]
 *     summary: Reschedule an appointment to a new date/time slot
 *     description: Either the owning citizen or the handling officer can initiate. A confirmed appointment reverts to pending.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: appointmentId
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [appointmentDate, timeSlot]
 *             properties:
 *               appointmentDate: { type: string, format: date }
 *               timeSlot: { type: string, example: "10:00 - 10:30" }
 *               reason: { type: string }
 *     responses:
 *       200:
 *         description: Rescheduled
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 message: { type: string }
 *                 data: { $ref: '#/components/schemas/Appointment' }
 *       400:
 *         description: Missing fields, invalid time slot, or same as current
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       404:
 *         description: Not found or cannot be rescheduled
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       409:
 *         description: New slot already booked
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /appointments/sign:
 *   post:
 *     tags: [Appointments]
 *     summary: Officer digitally signs/approves an appointment (requires MFA enabled)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [appointmentId, signatureData]
 *             properties:
 *               appointmentId: { type: string }
 *               signatureData: { type: string, description: "Base64 signed data" }
 *     responses:
 *       200:
 *         description: Signed
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 message: { type: string }
 *                 data: { $ref: '#/components/schemas/Appointment' }
 *       403:
 *         description: MFA must be enabled to digitally sign documents
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       404:
 *         description: Appointment or GN profile not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 */
