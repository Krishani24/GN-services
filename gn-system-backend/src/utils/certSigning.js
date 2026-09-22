const fs = require("fs");
const path = require("path");
const forge = require("node-forge");

// PKI-based signing for issued certificates. Unlike a plain SHA-256 hash
// (which only proves "this matches what's in our database"), an RSA
// signature can be verified by anyone holding the public key, without
// needing to contact the server or database — i.e. offline verification.
const KEYS_DIR = path.join(__dirname, "..", "..", "keys");
const PRIVATE_KEY_PATH = path.join(KEYS_DIR, "cert-signing-private.pem");
const PUBLIC_KEY_PATH = path.join(KEYS_DIR, "cert-signing-public.pem");

let keyPairCache = null;

// Generates a 2048-bit RSA keypair on first boot and persists it to disk so
// certificates signed by a previous server run stay verifiable. Loads the
// existing keypair on every subsequent boot.
const loadOrCreateKeyPair = () => {
  if (keyPairCache) return keyPairCache;

  if (fs.existsSync(PRIVATE_KEY_PATH) && fs.existsSync(PUBLIC_KEY_PATH)) {
    keyPairCache = {
      privateKey: forge.pki.privateKeyFromPem(fs.readFileSync(PRIVATE_KEY_PATH, "utf8")),
      publicKey: forge.pki.publicKeyFromPem(fs.readFileSync(PUBLIC_KEY_PATH, "utf8")),
      publicKeyPem: fs.readFileSync(PUBLIC_KEY_PATH, "utf8"),
    };
    return keyPairCache;
  }

  const { privateKey, publicKey } = forge.pki.rsa.generateKeyPair({ bits: 2048 });
  const privateKeyPem = forge.pki.privateKeyToPem(privateKey);
  const publicKeyPem = forge.pki.publicKeyToPem(publicKey);

  fs.mkdirSync(KEYS_DIR, { recursive: true });
  fs.writeFileSync(PRIVATE_KEY_PATH, privateKeyPem, { mode: 0o600 });
  fs.writeFileSync(PUBLIC_KEY_PATH, publicKeyPem);

  keyPairCache = { privateKey, publicKey, publicKeyPem };
  return keyPairCache;
};

// Canonical JSON (sorted keys, no whitespace) so signing and verification
// always hash the exact same bytes regardless of key insertion order.
const canonicalize = (data) => {
  const sortedObj = {};
  Object.keys(data)
    .sort()
    .forEach((key) => {
      sortedObj[key] = data[key];
    });
  return JSON.stringify(sortedObj);
};

// Signs certificate data with the server's private key. Returns the
// canonical payload string and a base64-encoded RSA-SHA256 signature.
const signCertificateData = (data) => {
  const { privateKey } = loadOrCreateKeyPair();
  const payload = canonicalize(data);

  const md = forge.md.sha256.create();
  md.update(payload, "utf8");
  const signatureBytes = privateKey.sign(md);

  return {
    payload,
    signature: forge.util.encode64(signatureBytes),
  };
};

// Verifies a signature against a payload string using the given PEM public
// key. Pure function — no filesystem/DB access — so it can run standalone
// (see scripts/verifyCertificate.js) for true offline verification.
const verifySignature = (payload, signatureBase64, publicKeyPem) => {
  try {
    const publicKey = forge.pki.publicKeyFromPem(publicKeyPem);
    const signatureBytes = forge.util.decode64(signatureBase64);

    const md = forge.md.sha256.create();
    md.update(payload, "utf8");

    return publicKey.verify(md.digest().bytes(), signatureBytes);
  } catch (err) {
    return false;
  }
};

const getPublicKeyPem = () => loadOrCreateKeyPair().publicKeyPem;

module.exports = {
  signCertificateData,
  verifySignature,
  canonicalize,
  getPublicKeyPem,
};
