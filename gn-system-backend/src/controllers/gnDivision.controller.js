const GNDivision = require("../models/GNDivision.model");

// Public: searchable/paginated division list for the citizen registration
// dropdown (and any other autocomplete). Deliberately does not return the
// full 1000s-row table in one response.
exports.getAll = async (req, res) => {
  try {
    const { search, province, district } = req.query;

    const filter = {};
    const searchTerm = typeof search === "string" ? search.trim() : "";
    if (searchTerm) {
      const escapedTerm = searchTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = { $regex: escapedTerm, $options: "i" };
      filter.$or = [{ divisionName: re }, { divisionCode: re }, { dsDivision: re }, { district: re }];
    }
    if (province) filter.province = province;
    if (district) filter.district = district;

    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);

    const [divisions, total] = await Promise.all([
      GNDivision.find(filter)
        .select("_id divisionCode divisionName dsDivision district province centerLat centerLon assignedOfficerId")
        .populate({
          path: "assignedOfficerId",
          select: "name gnCode archivedAt userId",
          populate: { path: "userId", select: "isActive" },
        })
        .sort({ divisionName: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      GNDivision.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: divisions,
      pagination: { total, page, limit, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Public: every division that has a centroid, for the map view's marker
// layer. Deliberately unpaginated (clustering needs the full point set at
// once) but excludes divisions with no centerLat/centerLon rather than
// sending null-coordinate markers.
exports.getMapPoints = async (req, res) => {
  try {
    const divisions = await GNDivision.find({ centerLat: { $exists: true }, centerLon: { $exists: true } })
      .select("_id divisionCode divisionName dsDivision district province centerLat centerLon")
      .lean();

    const totalCount = await GNDivision.countDocuments();

    res.json({
      success: true,
      data: divisions,
      meta: { withCentroid: divisions.length, total: totalCount },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
