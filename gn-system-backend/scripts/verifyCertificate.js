#!/usr/bin/env node
// Offline certificate verification tool.
//
// Proves the "verifiable offline" claim for the digital-signature feature:
// this script needs only (a) the JSON scanned from a certificate's QR code
// and (b) the system's public key PEM. It never touches the database, the
// running server, or the network.
//
// Usage:
//   node scripts/verifyCertificate.js <qr-payload.json> [public-key.pem]
//
// If public-key.pem is omitted, it defaults to keys/cert-signing-public.pem
// next to this script (only works if run on/copied from the same machine
// as the server — in a real deployment the public key would ship with this
// script or be fetched once from GET /api/documents/public-key).

const fs = require("fs");
const path = require("path");
const forge = require("node-forge");

const verifySignature = (payload, signatureBase64, publicKeyPem) => {
  const publicKey = forge.pki.publicKeyFromPem(publicKeyPem);
  const signatureBytes = forge.util.decode64(signatureBase64);
  const md = forge.md.sha256.create();
  md.update(payload, "utf8");
  return publicKey.verify(md.digest().bytes(), signatureBytes);
};

const main = () => {
  const [, , qrJsonPath, publicKeyPathArg] = process.argv;

  if (!qrJsonPath) {
    console.error("Usage: node scripts/verifyCertificate.js <qr-payload.json> [public-key.pem]");
    process.exit(1);
  }

  const publicKeyPath =
    publicKeyPathArg || path.join(__dirname, "..", "keys", "cert-signing-public.pem");

  if (!fs.existsSync(qrJsonPath)) {
    console.error(`QR payload file not found: ${qrJsonPath}`);
    process.exit(1);
  }
  if (!fs.existsSync(publicKeyPath)) {
    console.error(`Public key file not found: ${publicKeyPath}`);
    process.exit(1);
  }

  const { certificateNumber, payload, signature } = JSON.parse(fs.readFileSync(qrJsonPath, "utf8"));
  const publicKeyPem = fs.readFileSync(publicKeyPath, "utf8");

  if (!payload || !signature) {
    console.error("QR payload JSON must contain payload and signature fields.");
    process.exit(1);
  }

  const valid = verifySignature(payload, signature, publicKeyPem);

  console.log(`Certificate: ${certificateNumber || "(number not in payload)"}`);
  console.log(`Signed data: ${payload}`);
  console.log(valid ? "VALID — signature matches, certificate is authentic." : "INVALID — signature does not match. Certificate may be forged or altered.");
  process.exit(valid ? 0 : 2);
};

main();
