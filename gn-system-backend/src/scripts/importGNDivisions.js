// Bulk-imports GN divisions from a CSV into the GNDivision reference table.
// Usage: node src/scripts/importGNDivisions.js [path/to/file.csv]
// Defaults to src/data/gnDivisions.csv (currently a placeholder structure —
// 9 real provinces x a handful of real districts — swap in the full real
// division-level dataset at that path, or pass its path as an argv, once
// it's ready; no code change needed).
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
require("dotenv").config();

const GNDivision = require("../models/GNDivision.model");

const REQUIRED_COLUMNS = ["divisionCode", "divisionName", "dsDivision", "district", "province"];

// Minimal CSV line parser: handles quoted fields with embedded commas, no
// external dependency needed for a 5-column reference file.
const parseCsvLine = (line) => {
  const cells = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      cells.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
};

const parseCsv = (text) => {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];
  const header = parseCsvLine(lines[0]);
  const missing = REQUIRED_COLUMNS.filter((c) => !header.includes(c));
  if (missing.length) {
    throw new Error(`CSV is missing required column(s): ${missing.join(", ")}`);
  }
  return lines.slice(1).map((line) => {
    const cells = parseCsvLine(line);
    const row = {};
    header.forEach((col, idx) => (row[col] = cells[idx] ?? ""));
    return row;
  });
};

const run = async () => {
  const csvPath = path.resolve(process.argv[2] || path.join(__dirname, "../data/gnDivisions.csv"));
  if (!fs.existsSync(csvPath)) {
    throw new Error(`CSV file not found: ${csvPath}`);
  }

  const rows = parseCsv(fs.readFileSync(csvPath, "utf8"));
  if (rows.length === 0) {
    console.log("No rows found in CSV — nothing to import.");
    return;
  }

  await mongoose.connect(process.env.MONGO_URI);

  // Upsert by divisionCode so re-running the import (e.g. with a refreshed
  // dataset) updates existing rows instead of erroring on the unique index
  // or duplicating divisions.
  const operations = rows.map((row) => ({
    updateOne: {
      filter: { divisionCode: row.divisionCode },
      update: {
        $set: {
          divisionCode: row.divisionCode,
          divisionName: row.divisionName,
          dsDivision: row.dsDivision,
          district: row.district,
          province: row.province,
        },
      },
      upsert: true,
    },
  }));

  const result = await GNDivision.bulkWrite(operations);
  console.log(
    `GNDivision import complete: ${result.upsertedCount} inserted, ${result.modifiedCount} updated, ${rows.length} total rows processed.`
  );

  await mongoose.disconnect();
};

run().catch((err) => {
  console.error("GNDivision import failed:", err.message);
  process.exit(1);
});
