# Document OCR / Classification Service

Separate, additive Python microservice for the GN System FYP. Given a document
image, it classifies the document type (NIC or Birth Certificate, v1 scope)
and extracts a couple of ID fields via classic OCR/computer vision — a hybrid
OCR approach (OpenCV preprocessing + Tesseract + regex/keyword heuristics),
chosen over a pure vision-LLM pipeline for the academic depth it demonstrates
(explicit preprocessing, classification, and extraction stages rather than
one opaque model call).

This is **not** a replacement for `aiValidation.service.js` (Claude-vision
tampering/genuineness triage in the Node backend). That step stays untouched;
this service answers a different question — "what type of document is this,
and what does it say" — that the vision triage doesn't attempt.

## Setup

### 1. Install the Tesseract-OCR binary (required, not available via pip)

`pytesseract` is just a Python wrapper — it shells out to the actual
Tesseract binary, which must be installed separately on Windows:

1. Download the installer from the UB-Mannheim build:
   https://github.com/UB-Mannheim/tesseract/releases (e.g.
   `tesseract-ocr-w64-setup-5.4.0.20240606.exe`)
2. Run it and accept the default install path
   (`C:\Program Files\Tesseract-OCR`). This step needs an admin/UAC prompt.
3. Either add `C:\Program Files\Tesseract-OCR` to your PATH, **or** set the
   path explicitly in `main.py`:
   ```python
   pytesseract.pytesseract.tesseract_cmd = r"C:\Program Files\Tesseract-OCR\tesseract.exe"
   ```
4. Verify: `tesseract --version` in a new terminal.

> On this dev machine the install was attempted via `winget` but the
> required UAC elevation prompt can't be approved from an unattended/headless
> session — it has to be run interactively by a human once. See "Verification
> status" below for what was and wasn't tested as a result.

### 2. Python environment

```powershell
cd gn-system-backend/ocr-service
python -m venv venv
.\venv\Scripts\pip install -r requirements.txt
```

### 3. Run

```powershell
.\venv\Scripts\python -m uvicorn main:app --host 127.0.0.1 --port 8008
```

`GET /health` → `{"status": "ok"}`

## API contract

`POST /analyze-document`, `multipart/form-data`:
- `file`: image file
- `expectedType`: `"nic" | "birth_certificate" | "other"`

Always responds **HTTP 200**. The Node backend should treat a non-200 as an
infrastructure error, not a document-analysis outcome — this service never
returns one for a bad/garbage input, only for its own crash.

Success:
```json
{
  "success": true,
  "detectedType": "nic",
  "typeConfidence": 0.85,
  "typeMatch": true,
  "extractedFields": { "name": "TEST CITIZEN", "idNumber": "991234567V" },
  "ocrConfidence": 0.62,
  "rawText": "<first ~500 chars of raw OCR output>"
}
```

Failure (corrupt image, OCR error, etc.):
```json
{ "success": false, "message": "Could not process image: Could not decode image data" }
```

## Pipeline

1. **Preprocess** (`preprocess.py`, OpenCV): decode → grayscale → denoise
   (`fastNlMeansDenoising`) → contrast enhance (CLAHE) → deskew (Otsu
   threshold + `minAreaRect` angle estimate + affine rotation) → adaptive
   threshold for binarization.
2. **OCR** (`pytesseract`, English only — see Sinhala limitation below).
3. **Classify** (`classify.py`): keyword hits (`"SRI LANKA"`,
   `"IDENTITY CARD"`, `"NATIONAL IDENTITY"` for NIC; `"BIRTH CERTIFICATE"`,
   `"REGISTRAR GENERAL"` for birth certificates) plus an NIC-number regex
   (`\d{9}[vVxX]` old format, `\d{12}` new format) combine into a heuristic
   score. Anything that doesn't clear a minimal score → `"unknown"`.
4. **Extract** (`extract.py`): same NIC regex for `idNumber`; `name` via a
   `NAME:`-labelled line first, falling back to the first plausible all-caps
   line that isn't one of the document's own boilerplate words.

v1 scope is intentionally limited to NIC and Birth Certificate — the other
free-text checklist labels in `documentChecklist.js` (bank statements, land
deeds, etc.) are not classified and will always come back `"unknown"` rather
than a guess.

## Verification status

Done on this machine (Tesseract not installed, see above):
- `POST /analyze-document` with a non-image file (`not_an_image.png`, raw
  bytes) → `200 {"success": false, "message": "Could not process image: Could
  not decode image data"}`. Confirmed via `curl -w "%{http_code}"` → `200`.
- `POST /analyze-document` with a decodable-but-unreadable image (random
  noise PNG) → still `200 {"success": false, ...}` (OCR call itself failed
  cleanly, no 500, no crash).
- `preprocess_for_ocr()` run directly against a real synthetic NIC PNG
  (`test_images/synthetic_nic.png`, rendered with OpenCV text, no real
  citizen data) → completes without error, returns a binarized
  `(500, 800)` uint8 array.
- `classify_document()` / `extract_name()` / `extract_id_number()` run
  against text shaped like Tesseract's expected output for that same image
  → correctly returns `detectedType: "nic"`, `name: "TEST CITIZEN"`,
  `idNumber: "991234567V"`.

**Not done / needs a human with admin rights once:** the actual
`pytesseract.image_to_string()` call end-to-end against the real binary.
Tesseract's installer needs an interactive UAC approval that this automated
session couldn't click through. Once installed, re-run:
```powershell
.\venv\Scripts\python -m uvicorn main:app --host 127.0.0.1 --port 8008
curl -X POST http://127.0.0.1:8008/analyze-document -F "file=@test_images/synthetic_nic.png" -F "expectedType=nic"
```
and confirm `detectedType`/`extractedFields` come back plausible (they
already have for the pre-OCR stages, so the main remaining variable is OCR
text quality itself).

## Known limitations (for the FYP report)

- **Skew/image quality sensitivity**: deskew depends on `minAreaRect` over
  Otsu-thresholded foreground pixels; a cluttered background, low contrast,
  or a photo taken at a steep angle can produce a wrong or no correction.
  Denoising and CLAHE help but don't eliminate this.
- **Sinhala text is not supported.** Tesseract's English model
  (`lang="eng"`) is used; Sinhala text on real NICs/certificates will not be
  read, and this is not a silent partial failure — text that is Sinhala-only
  simply won't appear in `rawText`, which will reduce `ocrConfidence` and can
  cause classification to fall through to `"unknown"`. Proper Sinhala
  support needs trained `tessdata` (`sin.traineddata`) and is out of scope
  for v1.
- **Name extraction is a heuristic, not a parser.** It looks for a
  `NAME:`-labelled line, then falls back to "first all-caps line that looks
  like a name." Real documents with multi-line layouts, watermarks, or OCR
  noise breaking up the label can defeat this; `ocrConfidence` is a proxy
  signal (based on extracted text length) for how much to trust the result,
  not a verified accuracy measure.
- **`typeConfidence` and `ocrConfidence` are both hand-tuned heuristic
  scores**, not calibrated probabilities — useful for relative
  ranking/triage in the UI, not as a statistical guarantee.
