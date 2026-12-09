// Backfills GNDivision.centerLat/centerLon from a divisionCode -> centroid
// CSV (sourced from the Survey Dept of Sri Lanka / HDX COD-AB-LKA admin4
// boundaries — these are polygon centroids, not surveyed GN office
// locations). Run after importGNDivisions.js has populated the base table.
// Usage: node src/scripts/importGNDivisionCentroids.js [path/to/centroids.csv]
// Defaults to src/data/gnDivisionCentroids.csv.
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
require("dotenv").config();

const GNDivision = require("../models/GNDivision.model");

const parseCsv = (text) => {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const header = lines[0].split(",");
  return lines.slice(1).map((line) => {
    const cells = line.split(",");
    const row = {};
    header.forEach((col, idx) => (row[col] = cells[idx]));
    return row;
  });
};

const run = async () => {
  const csvPath = path.resolve(process.argv[2] || path.join(__dirname, "../data/gnDivisionCentroids.csv"));
  if (!fs.existsSync(csvPath)) {
    throw new Error(`CSV file not found: ${csvPath}`);
  }

  const rows = parseCsv(fs.readFileSync(csvPath, "utf8"));
  console.log(`Read ${rows.length} centroid rows from ${csvPath}`);

  await mongoose.connect(process.env.MONGO_URI);

  const totalDivisions = await GNDivision.countDocuments();

  const operations = rows.map((row) => ({
    updateOne: {
      filter: { divisionCode: row.divisionCode },
      update: { $set: { centerLat: parseFloat(row.centerLat), centerLon: parseFloat(row.centerLon) } },
    },
  }));

  const result = await GNDivision.bulkWrite(operations);
  const unmatchedCount = totalDivisions - result.matchedCount;

  console.log(
    `Centroid backfill complete: ${result.matchedCount}/${totalDivisions} GNDivision rows matched and updated ` +
      `(${((result.matchedCount / totalDivisions) * 100).toFixed(2)}%). ${unmatchedCount} division(s) left without a centroid.`
  );

  if (unmatchedCount > 0) {
    const unmatched = await GNDivision.find({ centerLat: { $exists: false } })
      .select("divisionCode divisionName district province")
      .limit(20)
      .lean();
    console.log("Sample of unmatched divisions (first 20):", unmatched);
  }

  await mongoose.disconnect();
};

run().catch((err) => {
  console.error("GNDivision centroid import failed:", err.message);
  process.exit(1);
});
