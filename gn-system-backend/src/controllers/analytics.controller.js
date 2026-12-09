const Citizen = require("../models/Citizen.model");
const GN = require("../models/GN.model");
const ServiceRequest = require("../models/ServiceRequest.model");

const GRANULARITY_UNITS = { day: "day", week: "week", month: "month" };
const STATUS_VALUES = ["submitted", "under_review", "approved", "rejected"];
const RESOLVED_STATUSES = ["approved", "rejected"];

function parseDateRange(query) {
  const match = {};
  if (query.startDate) {
    const d = new Date(query.startDate);
    if (isNaN(d.getTime())) throw { status: 400, message: "Invalid startDate" };
    match.$gte = d;
  }
  if (query.endDate) {
    const d = new Date(query.endDate);
    if (isNaN(d.getTime())) throw { status: 400, message: "Invalid endDate" };
    match.$lte = d;
  }
  return match;
}

// 1. Citizen registrations grouped by day/week/month, optional date range.
exports.getRegistrationsOverTime = async (req, res) => {
  try {
    const granularity = GRANULARITY_UNITS[req.query.granularity] ? req.query.granularity : "day";

    let dateRange;
    try {
      dateRange = parseDateRange(req.query);
    } catch (e) {
      return res.status(e.status).json({ success: false, message: e.message });
    }

    const pipeline = [
      ...(Object.keys(dateRange).length ? [{ $match: { createdAt: dateRange } }] : []),
      {
        $group: {
          _id: { $dateTrunc: { date: "$createdAt", unit: GRANULARITY_UNITS[granularity], timezone: "UTC" } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, date: "$_id", count: 1 } },
    ];

    const series = await Citizen.aggregate(pipeline);
    res.json({ success: true, data: { granularity, series } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// 2. ServiceRequest counts grouped by GN division, rolled up to
// district/province, optionally filtered by status. All rollups happen in
// the same aggregation call via $facet, never in application code.
exports.getRequestsByDivision = async (req, res) => {
  try {
    const match = {};
    if (req.query.status) {
      if (!STATUS_VALUES.includes(req.query.status)) {
        return res.status(400).json({
          success: false,
          message: `status must be one of: ${STATUS_VALUES.join(", ")}`,
        });
      }
      match.status = req.query.status;
    }

    const pipeline = [
      ...(Object.keys(match).length ? [{ $match: match }] : []),
      {
        $lookup: {
          from: "gndivisions",
          localField: "gnDivisionId",
          foreignField: "_id",
          as: "division",
        },
      },
      { $unwind: { path: "$division", preserveNullAndEmptyArrays: true } },
      {
        $facet: {
          byDivision: [
            {
              $group: {
                _id: "$gnDivisionId",
                divisionName: { $first: "$division.divisionName" },
                district: { $first: "$division.district" },
                province: { $first: "$division.province" },
                count: { $sum: 1 },
              },
            },
            { $project: { _id: 0, gnDivisionId: "$_id", divisionName: 1, district: 1, province: 1, count: 1 } },
            { $sort: { count: -1 } },
          ],
          byDistrict: [
            { $group: { _id: "$division.district", count: { $sum: 1 } } },
            { $project: { _id: 0, district: "$_id", count: 1 } },
            { $sort: { count: -1 } },
          ],
          byProvince: [
            { $group: { _id: "$division.province", count: { $sum: 1 } } },
            { $project: { _id: 0, province: "$_id", count: 1 } },
            { $sort: { count: -1 } },
          ],
        },
      },
    ];

    const [result] = await ServiceRequest.aggregate(pipeline);
    res.json({ success: true, data: result || { byDivision: [], byDistrict: [], byProvince: [] } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// 3. Avg/median processing time for resolved requests, by division and by
// requestType. ServiceRequest has no dedicated "resolvedAt" field, so
// updatedAt is used as the final-status timestamp — it only changes via
// updateStatus's request.save(), so for a resolved request it is the time
// the terminal status was set.
exports.getProcessingTime = async (req, res) => {
  try {
    const pipeline = [
      { $match: { status: { $in: RESOLVED_STATUSES } } },
      { $addFields: { processingMs: { $subtract: ["$updatedAt", "$createdAt"] } } },
      {
        $facet: {
          byDivision: [
            {
              $group: {
                _id: "$gnDivisionId",
                avgMs: { $avg: "$processingMs" },
                medianMs: { $percentile: { input: "$processingMs", p: [0.5], method: "approximate" } },
                count: { $sum: 1 },
              },
            },
            { $project: { _id: 0, gnDivisionId: "$_id", avgMs: 1, medianMs: { $first: "$medianMs" }, count: 1 } },
            { $sort: { count: -1 } },
          ],
          byRequestType: [
            {
              $group: {
                _id: "$requestType",
                avgMs: { $avg: "$processingMs" },
                medianMs: { $percentile: { input: "$processingMs", p: [0.5], method: "approximate" } },
                count: { $sum: 1 },
              },
            },
            { $project: { _id: 0, requestType: "$_id", avgMs: 1, medianMs: { $first: "$medianMs" }, count: 1 } },
            { $sort: { count: -1 } },
          ],
        },
      },
    ];

    const [result] = await ServiceRequest.aggregate(pipeline);
    res.json({ success: true, data: result || { byDivision: [], byRequestType: [] } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// 4. Dashboard-header totals.
exports.getAnalyticsSummary = async (req, res) => {
  try {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [totalCitizens, totalOfficers, requestsByStatusAgg, resolvedLast7Agg] = await Promise.all([
      Citizen.countDocuments(),
      GN.countDocuments(),
      ServiceRequest.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      ServiceRequest.aggregate([
        { $match: { status: { $in: RESOLVED_STATUSES }, updatedAt: { $gte: sevenDaysAgo } } },
        { $count: "count" },
      ]),
    ]);

    const requestsByStatus = { submitted: 0, under_review: 0, approved: 0, rejected: 0 };
    for (const row of requestsByStatusAgg) requestsByStatus[row._id] = row.count;

    res.json({
      success: true,
      data: {
        totalCitizens,
        totalOfficers,
        requestsByStatus,
        totalRequests: Object.values(requestsByStatus).reduce((a, b) => a + b, 0),
        resolvedLast7Days: resolvedLast7Agg[0]?.count || 0,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
