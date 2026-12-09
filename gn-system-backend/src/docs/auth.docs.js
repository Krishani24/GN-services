/**
 * @swagger
 * /auth/register/citizen:
 *   post:
 *     tags: [Auth]
 *     summary: Register a new citizen account
 *     description: Creates the User + Citizen records and emails (or returns, if email isn't configured) a 6-digit OTP to verify before the account can log in.
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [fullName, nic, phone, email, password, address, gnDivisionId]
 *             properties:
 *               fullName: { type: string, example: "Nimal Perera" }
 *               nic: { type: string, example: "991234567V" }
 *               phone: { type: string, example: "0771234567" }
 *               email: { type: string, format: email }
 *               password: { type: string, format: password, minLength: 8 }
 *               address: { type: string }
 *               gnDivisionId: { type: string, description: "ObjectId of the chosen GN division (GET /gn-divisions) — independent of whether an officer has signed up for it yet" }
 *     responses:
 *       201:
 *         description: Registered — verify with the returned tempToken via /auth/verify-otp
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 mfaRequired: { type: boolean, example: true }
 *                 tempToken: { type: string }
 *                 role: { type: string, example: citizen }
 *                 user: { $ref: '#/components/schemas/UserSummary' }
 *                 citizen:
 *                   type: object
 *                   properties: { id: { type: string }, fullName: { type: string } }
 *                 phone: { type: string }
 *                 otpSent: { type: boolean }
 *                 otp: { type: string, nullable: true, description: "Only present when email delivery is not configured (dev/demo fallback)" }
 *       400:
 *         description: Missing fields, email already registered, NIC already registered, or GN not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /auth/login:
 *   post:
 *     tags: [Auth]
 *     summary: Log in (citizen, GN officer, or admin)
 *     description: Returns tokens directly after password authentication. Citizen accounts must first complete registration email OTP verification.
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email: { type: string, format: email }
 *               password: { type: string, format: password }
 *     responses:
 *       200:
 *         description: Logged in
 *         content:
 *           application/json:
 *             schema:
 *               oneOf:
 *                 - type: object
 *                   properties:
 *                     success: { type: boolean, example: true }
 *                     accessToken: { type: string }
 *                     refreshToken: { type: string }
 *                     role: { type: string }
 *                     user: { $ref: '#/components/schemas/UserSummary' }
 *       400:
 *         description: Invalid request
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       401:
 *         description: Invalid credentials
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /auth/verify-otp:
 *   post:
 *     tags: [Auth]
 *     summary: Verify citizen registration email OTP and receive tokens
 *     description: Used only for citizen registration email verification. Admin and GN officer logins do not require OTP.
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [tempToken, otp]
 *             properties:
 *               tempToken: { type: string }
 *               otp: { type: string, example: "123456" }
 *     responses:
 *       200:
 *         description: Verified — tokens issued
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 accessToken: { type: string }
 *                 refreshToken: { type: string }
 *                 role: { type: string }
 *                 user: { $ref: '#/components/schemas/UserSummary' }
 *       400:
 *         description: Missing/invalid/expired token
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       401:
 *         description: Invalid OTP
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       404:
 *         description: User not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /auth/refresh:
 *   post:
 *     tags: [Auth]
 *     summary: Exchange a refresh token for a new access + refresh token pair
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [refreshToken]
 *             properties:
 *               refreshToken: { type: string }
 *     responses:
 *       200:
 *         description: New tokens issued
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 accessToken: { type: string }
 *                 refreshToken: { type: string }
 *       401:
 *         description: Refresh token invalid or expired
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /auth/logout:
 *   post:
 *     tags: [Auth]
 *     summary: Log out (invalidates the stored refresh token)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Logged out
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties: { success: { type: boolean, example: true }, message: { type: string } }
 *       401:
 *         description: Unauthorized
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /auth/me:
 *   get:
 *     tags: [Auth]
 *     summary: Get the currently authenticated user's basic account info
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Current account info (role-agnostic; see /citizen/profile or /gn/profile for role-specific detail)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   properties:
 *                     id: { type: string }
 *                     email: { type: string }
 *                     role: { type: string }
 *                     isVerified: { type: boolean }
 *                     mfaEnabled: { type: boolean }
 *                     createdAt: { type: string, format: date-time }
 *       401:
 *         description: Unauthorized
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *
 * /auth/change-password:
 *   patch:
 *     tags: [Auth]
 *     summary: Change the authenticated user's own password
 *     description: Invalidates existing sessions by clearing the stored refresh token.
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [currentPassword, newPassword]
 *             properties:
 *               currentPassword: { type: string, format: password }
 *               newPassword: { type: string, format: password, minLength: 8 }
 *     responses:
 *       200:
 *         description: Password changed
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties: { success: { type: boolean, example: true }, message: { type: string } }
 *       400:
 *         description: Missing fields or new password too short
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       401:
 *         description: Current password incorrect, or unauthorized
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 */
