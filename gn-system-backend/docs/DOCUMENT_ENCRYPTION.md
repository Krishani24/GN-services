# Document encryption at rest

## Configure the server key

Set `DOCUMENT_ENCRYPTION_KEY` in the backend's ignored `.env` file or the deployment secret manager. It must be the Base64 encoding of exactly 32 cryptographically random bytes. Set `DOCUMENT_ENCRYPTION_KEY_VERSION` to a short version label (defaults to `v1`). Do not put a real key in `.env.example`, source control, MongoDB, uploaded files, issue reports, or logs.

For Windows PowerShell, generate the value without printing it to the terminal:

```powershell
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
$key = [Convert]::ToBase64String($bytes)
Set-Clipboard $key
$rng.Dispose()
Remove-Variable bytes, rng, key
```

Paste the clipboard value into the backend `.env` as `DOCUMENT_ENCRYPTION_KEY=...`; then clear the clipboard. Keep a protected backup of the key. Losing it makes encrypted files unreadable. A key version is recorded per file; changing the active key does not itself re-encrypt old files, so do not rotate/remove a key until a version-aware re-encryption procedure is deployed.

The API returns a configuration error for uploads/resubmissions when the key is missing or malformed. New permanent file bytes are AES-256-GCM ciphertext. Nonce, authentication tag, key version, and SHA-256 digest are stored as metadata; the encryption key is not stored in the database. Validation runs against a short-lived plaintext file under the operating-system temp directory, which is deleted on success and failure.

## Private preview and download

Use the authenticated `GET /api/documents/:documentId/files/:fileId/download` endpoint. Add `?disposition=inline` for an inline preview; omit it for the existing attachment/download behavior. The endpoint checks document ownership or the linked GN officer assignment before reading/decrypting and sends no bytes unless GCM authentication succeeds. Internal storage paths and cryptographic metadata are omitted from document JSON responses. Do not mount `uploads/documents` as static/public content.

For deployed demos, terminate TLS at the public reverse proxy/load balancer and require HTTPS for all browser/API traffic. Keep the backend and document directory on private server-side storage.

## Migrate legacy plaintext files

Back up the database and document directory first. Configure the same server key/version that the application will use, then from `gn-system-backend` run:

```powershell
node src/scripts/migrateDocumentEncryption.js
```

The script scans document file records, encrypts each legacy file to a new private file, decrypts and verifies the new copy, and only then switches the MongoDB reference. The old plaintext file is removed after the database save. A temporary source-path marker makes interrupted cleanup retryable. The script prints counts only, never citizen/file names or contents. Re-running it verifies encrypted files and finishes any pending cleanup. Exit code `2` means legacy/missing files or cleanup still need attention; exit code `1` means configuration/connectivity prevented the run.

Do not run the migration against a production database until the key is backed up and a database/filesystem backup exists. Test first against a local copy or synthetic document directory. Review the final count and investigate any `legacyFilesRemaining`, `missingLegacyFiles`, `failures`, or `cleanupPending` values before treating migration as complete.
