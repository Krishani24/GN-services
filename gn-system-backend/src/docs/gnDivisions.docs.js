/**
 * @swagger
 * /gn-divisions:
 *   get:
 *     tags: [GN Divisions]
 *     summary: Search/list GN divisions (reference table, independent of officer accounts)
 *     description: Backs the citizen registration dropdown's autocomplete. Returns a paginated, optionally filtered slice — never the full table in one response.
 *     security: []
 *     parameters:
 *       - in: query
 *         name: search
 *         schema: { type: string }
 *         description: Case-insensitive partial match on divisionName
 *       - in: query
 *         name: province
 *         schema: { type: string }
 *       - in: query
 *         name: district
 *         schema: { type: string }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 20, maximum: 100 }
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *     responses:
 *       200:
 *         description: Matching divisions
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
 *                       divisionCode: { type: string, example: "COL-01" }
 *                       divisionName: { type: string, example: "Colombo 01" }
 *                       dsDivision: { type: string, example: "Colombo" }
 *                       district: { type: string, example: "Colombo" }
 *                       province: { type: string, example: "Western" }
 *                 pagination:
 *                   type: object
 *                   properties:
 *                     total: { type: integer }
 *                     page: { type: integer }
 *                     limit: { type: integer }
 *                     pages: { type: integer }
 */
