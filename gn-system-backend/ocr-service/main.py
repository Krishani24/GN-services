import logging
import os
import shutil
from pathlib import Path

import cv2
import numpy as np
import pytesseract
from fastapi import FastAPI, File, Form, UploadFile
from fastapi.responses import JSONResponse

from classify import classify_document
from extract import extract_id_numbers, extract_name_with_source
from preprocess import preprocess_for_ocr

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("ocr-service")

app = FastAPI(title="GN System Document OCR Service")

# Resolve a local Windows installation even when it was installed after the
# terminal opened and is absent from that terminal's PATH.
if not shutil.which("tesseract"):
    tesseract_path = Path(os.environ.get("TESSERACT_CMD", r"C:\Program Files\Tesseract-OCR\tesseract.exe"))
    if tesseract_path.is_file():
        pytesseract.pytesseract.tesseract_cmd = str(tesseract_path)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/analyze-document")
async def analyze_document(file: UploadFile = File(...), expectedType: str = Form(...)):
    try:
        image_bytes = await file.read()
        processed = preprocess_for_ocr(image_bytes)
    except Exception as exc:
        logger.warning("Preprocessing failed for %s: %s", file.filename, exc)
        return JSONResponse(status_code=200, content={
            "success": False,
            "message": f"Could not process image: {exc}",
        })

    try:
        raw_text = pytesseract.image_to_string(processed, lang="eng")
    except Exception as exc:
        logger.warning("OCR failed for %s: %s", file.filename, exc)
        return JSONResponse(status_code=200, content={
            "success": False,
            "message": f"OCR failed: {exc}",
        })

    # Binarization can turn a single NIC digit into another digit. Read the
    # original pixels independently and retain candidates from both passes.
    # The backend compares all candidates with the registered number; OCR
    # alone never confirms identity.
    alternate_text = ""
    if expectedType == "nic":
        try:
            original = cv2.imdecode(np.frombuffer(image_bytes, dtype=np.uint8), cv2.IMREAD_COLOR)
            if original is not None:
                alternate_text = pytesseract.image_to_string(original, lang="eng", config="--psm 11")
        except Exception as exc:
            logger.warning("Original-image OCR pass failed for %s: %s", file.filename, exc)

    detected_type, type_confidence = classify_document(raw_text)
    id_numbers = list(dict.fromkeys([*extract_id_numbers(raw_text), *extract_id_numbers(alternate_text)]))
    id_number = id_numbers[0] if id_numbers else None
    name, name_source = extract_name_with_source(raw_text)

    stripped_text = raw_text.strip()
    # Heuristic only: longer, non-trivial extracted text implies the binarized
    # image had legible strokes for Tesseract to work with. This is not a
    # per-character confidence score from Tesseract itself.
    ocr_confidence = min(1.0, len(stripped_text) / 150) if stripped_text else 0.0

    return {
        "success": True,
        "detectedType": detected_type,
        "typeConfidence": round(type_confidence, 2),
        # No readable evidence is inconclusive, not proof that the uploaded
        # document is the wrong type (common with real, worn or bilingual NICs).
        "typeMatch": None if detected_type == "unknown" else detected_type == expectedType,
        "extractedFields": {
            "name": name,
            "nameSource": name_source,
            "idNumber": id_number,
            "idNumberCandidates": id_numbers,
        },
        "ocrConfidence": round(ocr_confidence, 2),
        "rawText": raw_text[:500],
    }
