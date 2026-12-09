const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });

const mongoose = require("mongoose");
const Document = require("../models/Document.model");
const { getEncryptionConfig } = require("../services/documentEncryption.service");
const { migrateDocumentFiles } = require("../services/documentMigration.service");

const main = async () => {
  let cursor;
  try {
    getEncryptionConfig();
    if (!process.env.MONGO_URI) {
      throw new Error("MONGO_URI is not configured.");
    }
    await mongoose.connect(process.env.MONGO_URI);
    cursor = Document.find({ "uploadedFiles.fileUrl": { $exists: true, $ne: null } })
      .select("+uploadedFiles.fileHash")
      .cursor();
    const report = await migrateDocumentFiles(cursor);
    console.log("Document encryption migration summary:", JSON.stringify(report));
    if (report.legacyFilesRemaining > 0 || report.failures > 0 || report.cleanupPending > 0) {
      process.exitCode = 2;
    }
  } catch (error) {
    const message = error.code === "DOCUMENT_ENCRYPTION_CONFIG"
      ? error.message
      : error.message === "MONGO_URI is not configured."
        ? error.message
        : "Migration could not complete. Check database connectivity and server configuration; no document contents or keys were logged.";
    console.error(message);
    process.exitCode = 1;
  } finally {
    if (cursor) await cursor.close().catch(() => {});
    if (mongoose.connection.readyState) await mongoose.disconnect().catch(() => {});
  }
};

main();
