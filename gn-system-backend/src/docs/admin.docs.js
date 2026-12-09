/**
 * @swagger
 * /admin/overview:
 *   get:
 *     tags: [Admin]
 *     summary: Admin dashboard overview — live counts, divisions, recent activity
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Overview snapshot
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   properties:
 *                     stats:
 *                       type: object
 *                       properties:
 *                         citizens: { type: integer }
 *                         officers: { type: integer }
 *                         appointments: { type: integer }
 *                         documents: { type: integer }
 *                         pendingDocuments: { type: integer }
 *                         pendingAppointments: { type: integer }
 *                     divisions:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           id: { type: string }
 *                           name: { type: string }
 *                           officers: { type: integer }
 *                           citizens: { type: integer }
 *                           status: { type: string, enum: [healthy, stable, warning] }
 *                     services:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties: { key: { type: string }, label: { type: string }, fee: { type: string } }
 *                     documentTypes:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties: { key: { type: string }, label: { type: string } }
 *                     recentAppointments: { type: array, items: { $ref: '#/components/schemas/Appointment' } }
 *                     recentDocuments: { type: array, items: { $ref: '#/components/schemas/DocumentApplication' } }
 *
 * /admin/citizens:
 *   get:
 *     tags: [Admin]
 *     summary: List all citizens (admin)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Citizens with officer/account info populated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data: { type: array, items: { $ref: '#/components/schemas/Citizen' } }
 *
 * /admin/officers:
 *   get:
 *     tags: [Admin]
 *     summary: List all GN officers (admin)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Officers with account info populated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data: { type: array, items: { $ref: '#/components/schemas/GN' } }
 *   post:
 *     tags: [Admin]
 *     summary: Create a new GN officer account (admin-provisioned only)
 *     description: GN officers must never self-register — only an admin can create one. Emails the temporary password to the officer.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, email, password, gnCode, divisionId, divisionName]
 *             properties:
 *               name: { type: string }
 *               email: { type: string, format: email }
 *               password: { type: string, format: password, minLength: 8 }
 *               phone: { type: string }
 *               gnCode: { type: string, example: "WP/COL/001" }
 *               divisionId: { type: string }
 *               divisionName: { type: string }
 *     responses:
 *       201:
 *         description: Officer created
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
 *                     officer: { $ref: '#/components/schemas/GN' }
 *                     user: { $ref: '#/components/schemas/UserSummary' }
 *       400:
 *         description: Missing fields, password too short, email or GN code already in use
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /admin/divisions:
 *   get:
 *     tags: [Admin]
 *     summary: Live per-division officer/citizen counts and health status
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Division summaries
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
 *                       id: { type: string }
 *                       name: { type: string }
 *                       officers: { type: integer }
 *                       citizens: { type: integer }
 *                       status: { type: string, enum: [healthy, stable, warning] }
 *
 * /admin/services:
 *   get:
 *     tags: [Admin]
 *     summary: List the fixed service catalog (fees)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Service list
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
 *                     properties: { key: { type: string }, label: { type: string }, fee: { type: string } }
 *
 * /admin/reports:
 *   get:
 *     tags: [Admin]
 *     summary: Summary report figures (approval rate, turnaround, division count)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Report summary
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   properties:
 *                     approvalRate: { type: integer, example: 87 }
 *                     completedAppointments: { type: integer }
 *                     averageProcessingDays: { type: number }
 *                     activeDivisions: { type: integer }
 *                     approvedDocuments: { type: integer }
 *                     rejectedDocuments: { type: integer }
 *
 * /admin/analytics:
 *   get:
 *     tags: [Admin]
 *     summary: Analytics dashboard (Feature 5) — live DB aggregates only
 *     description: All figures are computed directly from Appointment/Document collections; there is no historical before/after comparison dataset.
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Analytics summary
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data: { $ref: '#/components/schemas/AnalyticsSummary' }
 *
 * /admin/audit-logs:
 *   get:
 *     tags: [Admin]
 *     summary: Paginated, filterable audit trail
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 25 }
 *       - in: query
 *         name: action
 *         schema: { type: string }
 *         description: "Exact audit action key, e.g. document.approved"
 *       - in: query
 *         name: actorRole
 *         schema: { type: string, enum: [citizen, gn, admin] }
 *     responses:
 *       200:
 *         description: Audit log page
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
 *                       action: { type: string }
 *                       targetType: { type: string }
 *                       targetId: { type: string }
 *                       description: { type: string }
 *                       actorRole: { type: string }
 *                       createdAt: { type: string, format: date-time }
 *                 pagination:
 *                   type: object
 *                   properties:
 *                     page: { type: integer }
 *                     limit: { type: integer }
 *                     total: { type: integer }
 *                     pages: { type: integer }
 *
 * /admin/citizens/{citizenId}/status:
 *   patch:
 *     tags: [Admin]
 *     summary: Suspend or reactivate a citizen's account
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: citizenId
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [isActive]
 *             properties: { isActive: { type: boolean } }
 *     responses:
 *       200:
 *         description: Status updated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties: { success: { type: boolean, example: true }, message: { type: string } }
 *       404:
 *         description: Citizen not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /admin/officers/{officerId}/status:
 *   patch:
 *     tags: [Admin]
 *     summary: Suspend or reactivate an officer's account
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: officerId
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [isActive]
 *             properties: { isActive: { type: boolean } }
 *     responses:
 *       200:
 *         description: Status updated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties: { success: { type: boolean, example: true }, message: { type: string } }
 *       404:
 *         description: Officer not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /admin/officers/{officerId}/duty-schedule:
 *   patch:
 *     tags: [Admin]
 *     summary: Admin sets/replaces any officer's weekly duty schedule
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: officerId
 *         required: true
 *         schema: { type: string }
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
 *       404:
 *         description: Officer not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 */
