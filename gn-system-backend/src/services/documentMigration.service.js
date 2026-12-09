const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const {
  DOCUMENT_STORAGE_DIR,
  decryptBuffer,
  writeEncryptedFile,
} = require("./documentEncryption.service");

const resolvePrivateFile = (fileUrl, storageDir) => {
  if (!fileUrl || typeof fileUrl !== "string") return null;
  const candidates = path.isAbsolute(fileUrl)
    ? [path.resolve(fileUrl)]
    : [
        path.resolve(process.cwd(), fileUrl),
        path.resolve(storageDir, path.basename(fileUrl)),
      ];
  for (const candidate of candidates) {
    const relative = path.relative(path.resolve(storageDir), candidate);
    if (relative && !relative.startsWith("..") && !path.isAbsolute(relative)) return candidate;
  }
  return null;
};

const sha256 = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");

const migrateDocumentFiles = async (documents, { storageDir = DOCUMENT_STORAGE_DIR } = {}) => {
  const report = {
    documentsScanned: 0,
    filesScanned: 0,
    encryptedFilesVerified: 0,
    filesMigrated: 0,
    legacyFilesRemaining: 0,
    missingLegacyFiles: 0,
    cleanupPending: 0,
    failures: 0,
  };

  for await (const document of documents) {
    report.documentsScanned += 1;
    for (const file of document.uploadedFiles || []) {
      if (!file.fileUrl) continue;
      report.filesScanned += 1;

      if (file.encryption?.algorithm === "aes-256-gcm") {
        try {
          const encryptedPath = resolvePrivateFile(file.fileUrl, storageDir);
          if (!encryptedPath || !fs.existsSync(encryptedPath)) throw new Error("Encrypted file is missing");
          const verifiedPlaintext = decryptBuffer(fs.readFileSync(encryptedPath), file.encryption);
          const digest = sha256(verifiedPlaintext);
          if (file.fileHash && file.fileHash !== digest) throw new Error("Encrypted file digest mismatch");
          file.fileHash = digest;
          report.encryptedFilesVerified += 1;

          const legacyPath = file.encryption.migrationSourcePath
            ? resolvePrivateFile(file.encryption.migrationSourcePath, storageDir)
            : null;
          if (legacyPath && fs.existsSync(legacyPath)) {
            try {
              fs.unlinkSync(legacyPath);
              file.encryption.migrationSourcePath = undefined;
              await document.save();
            } catch (_cleanupError) {
              report.cleanupPending += 1;
              if (fs.existsSync(legacyPath)) report.legacyFilesRemaining += 1;
            }
          } else if (file.encryption.migrationSourcePath) {
            file.encryption.migrationSourcePath = undefined;
            await document.save();
          }
        } catch (_error) {
          report.failures += 1;
          report.legacyFilesRemaining += 1;
        }
        continue;
      }

      const legacyPath = resolvePrivateFile(file.fileUrl, storageDir);
      if (!legacyPath || !fs.existsSync(legacyPath)) {
        report.missingLegacyFiles += 1;
        report.legacyFilesRemaining += 1;
        continue;
      }

      let encryptedFile;
      let referenceSwitched = false;
      try {
        const plaintext = fs.readFileSync(legacyPath);
        const digest = sha256(plaintext);
        encryptedFile = writeEncryptedFile(plaintext, { storageDir });
        const roundTrip = decryptBuffer(fs.readFileSync(encryptedFile.filePath), encryptedFile.metadata);
        if (sha256(roundTrip) !== digest) throw new Error("Encrypted copy verification failed");

        file.fileUrl = encryptedFile.filePath;
        file.fileHash = digest;
        file.encryption = {
          ...encryptedFile.metadata,
          migrationSourcePath: legacyPath,
        };
        await document.save();
        referenceSwitched = true;
        report.filesMigrated += 1;
      } catch (_error) {
        if (encryptedFile?.filePath && !referenceSwitched) {
          try { fs.unlinkSync(encryptedFile.filePath); } catch (_cleanupError) { /* best effort */ }
        }
        report.failures += 1;
        report.legacyFilesRemaining += 1;
        continue;
      }

      try {
        fs.unlinkSync(legacyPath);
        file.encryption.migrationSourcePath = undefined;
        await document.save();
      } catch (_cleanupError) {
        report.cleanupPending += 1;
        if (fs.existsSync(legacyPath)) report.legacyFilesRemaining += 1;
      }
    }
  }

  return report;
};

module.exports = { migrateDocumentFiles, resolvePrivateFile };
