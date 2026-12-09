const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");

const DOCUMENT_STORAGE_DIR = path.resolve(__dirname, "../../uploads/documents");
const ENCRYPTION_ALGORITHM = "aes-256-gcm";
const KEY_BYTES = 32;
const NONCE_BYTES = 12;
const AUTH_TAG_BYTES = 16;

class DocumentEncryptionConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = "DocumentEncryptionConfigError";
    this.code = "DOCUMENT_ENCRYPTION_CONFIG";
  }
}

const getEncryptionConfig = () => {
  const encodedKey = String(process.env.DOCUMENT_ENCRYPTION_KEY || "").trim();
  if (!encodedKey) {
    throw new DocumentEncryptionConfigError(
      "Document encryption is not configured. Set DOCUMENT_ENCRYPTION_KEY to a base64-encoded 32-byte key."
    );
  }

  const key = Buffer.from(encodedKey, "base64");
  if (key.length !== KEY_BYTES || key.toString("base64") !== encodedKey) {
    throw new DocumentEncryptionConfigError(
      "DOCUMENT_ENCRYPTION_KEY is invalid. It must be a base64-encoded 32-byte key."
    );
  }

  const keyVersion = String(process.env.DOCUMENT_ENCRYPTION_KEY_VERSION || "v1").trim();
  if (!/^[A-Za-z0-9._-]{1,32}$/.test(keyVersion)) {
    throw new DocumentEncryptionConfigError("DOCUMENT_ENCRYPTION_KEY_VERSION must be 1–32 letters, digits, dots, underscores, or hyphens.");
  }
  return { key, keyVersion };
};

const requireEncryptionConfig = (_req, res, next) => {
  try {
    getEncryptionConfig();
    next();
  } catch (error) {
    if (error.code !== "DOCUMENT_ENCRYPTION_CONFIG") return next(error);
    res.status(503).json({ success: false, code: error.code, message: error.message });
  }
};

const encryptBuffer = (plaintext) => {
  const { key, keyVersion } = getEncryptionConfig();
  const nonce = crypto.randomBytes(NONCE_BYTES);
  const cipher = crypto.createCipheriv(ENCRYPTION_ALGORITHM, key, nonce, { authTagLength: AUTH_TAG_BYTES });
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return {
    ciphertext,
    metadata: {
      algorithm: ENCRYPTION_ALGORITHM,
      nonce: nonce.toString("base64"),
      authenticationTag: cipher.getAuthTag().toString("base64"),
      keyVersion,
    },
  };
};

const decryptBuffer = (ciphertext, metadata) => {
  const { key, keyVersion } = getEncryptionConfig();
  if (!metadata || metadata.algorithm !== ENCRYPTION_ALGORITHM) {
    throw new Error("Document encryption metadata is missing or unsupported.");
  }
  if (metadata.keyVersion !== keyVersion) {
    throw new Error(`No document encryption key is configured for key version ${metadata.keyVersion || "(missing)"}.`);
  }

  const nonce = Buffer.from(String(metadata.nonce || ""), "base64");
  const authenticationTag = Buffer.from(String(metadata.authenticationTag || ""), "base64");
  if (nonce.length !== NONCE_BYTES || authenticationTag.length !== AUTH_TAG_BYTES) {
    throw new Error("Document encryption metadata is invalid.");
  }

  try {
    const decipher = crypto.createDecipheriv(ENCRYPTION_ALGORITHM, key, nonce, { authTagLength: AUTH_TAG_BYTES });
    decipher.setAuthTag(authenticationTag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } catch (_error) {
    throw new Error("Document authentication failed; the encrypted file may be damaged or modified.");
  }
};

const writeEncryptedFile = (plaintext, { storageDir = DOCUMENT_STORAGE_DIR } = {}) => {
  const { ciphertext, metadata } = encryptBuffer(plaintext);
  fs.mkdirSync(storageDir, { recursive: true, mode: 0o700 });
  const fileName = `${crypto.randomBytes(24).toString("hex")}.enc`;
  const filePath = path.join(storageDir, fileName);
  const temporaryPath = `${filePath}.tmp-${crypto.randomBytes(8).toString("hex")}`;
  try {
    fs.writeFileSync(temporaryPath, ciphertext, { flag: "wx", mode: 0o600 });
    fs.renameSync(temporaryPath, filePath);
  } catch (error) {
    try { fs.unlinkSync(temporaryPath); } catch (_cleanupError) { /* best effort */ }
    throw error;
  }
  return { filePath, fileName, metadata };
};

const createTemporaryPlaintextFile = (plaintext, extension = ".bin") => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "gn-document-"));
  const filePath = path.join(directory, `${crypto.randomBytes(16).toString("hex")}${extension}`);
  try {
    fs.writeFileSync(filePath, plaintext, { flag: "wx", mode: 0o600 });
  } catch (error) {
    try { fs.rmSync(directory, { recursive: true, force: true }); } catch (_cleanupError) { /* best effort */ }
    throw error;
  }
  return {
    filePath,
    cleanup: () => {
      try { fs.rmSync(directory, { recursive: true, force: true }); } catch (_cleanupError) { /* best effort */ }
    },
  };
};

const resolveStoredPath = (fileUrl) => {
  if (!fileUrl || typeof fileUrl !== "string") throw new Error("Document storage path is missing.");
  const candidates = path.isAbsolute(fileUrl)
    ? [path.resolve(fileUrl)]
    : [path.resolve(process.cwd(), fileUrl), path.resolve(__dirname, "../../", fileUrl)];
  for (const absolutePath of candidates) {
    const relativePath = path.relative(DOCUMENT_STORAGE_DIR, absolutePath);
    if (relativePath && !relativePath.startsWith("..") && !path.isAbsolute(relativePath)) {
      return absolutePath;
    }
  }
  throw new Error("Document storage path is outside private document storage.");
};

module.exports = {
  DOCUMENT_STORAGE_DIR,
  DocumentEncryptionConfigError,
  createTemporaryPlaintextFile,
  decryptBuffer,
  encryptBuffer,
  getEncryptionConfig,
  requireEncryptionConfig,
  resolveStoredPath,
  writeEncryptedFile,
};
