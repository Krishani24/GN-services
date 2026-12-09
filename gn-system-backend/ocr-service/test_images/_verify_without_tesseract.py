"""
One-off verification script (not part of the service) used because Tesseract
isn't installed on this machine yet. Proves two things independently:
1. preprocess_for_ocr runs end-to-end on the real synthetic NIC PNG without
   raising (decode -> grayscale -> denoise -> CLAHE -> deskew -> threshold).
2. classify_document / extract_name / extract_id_number correctly handle
   text shaped like what Tesseract would emit for that same image.
Delete this file once Tesseract is installed and the real end-to-end test
(verify_live.ps1 equivalent) has been run instead.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from preprocess import preprocess_for_ocr
from classify import classify_document
from extract import extract_id_number, extract_name

HERE = os.path.dirname(os.path.abspath(__file__))

with open(os.path.join(HERE, "synthetic_nic.png"), "rb") as f:
    nic_bytes = f.read()

processed = preprocess_for_ocr(nic_bytes)
print("preprocess_for_ocr OK, output shape:", processed.shape, "dtype:", processed.dtype)

simulated_tesseract_output = (
    "DEMOCRATIC SOCIALIST REPUBLIC OF SRI LANKA\n"
    "NATIONAL IDENTITY CARD\n"
    "\n"
    "NAME: TEST CITIZEN\n"
    "NIC: 991234567V\n"
    "DATE OF BIRTH: 1999-05-12\n"
)

detected_type, confidence = classify_document(simulated_tesseract_output)
name = extract_name(simulated_tesseract_output)
id_number = extract_id_number(simulated_tesseract_output)

print("detectedType:", detected_type, "confidence:", confidence)
print("name:", name)
print("idNumber:", id_number)

assert detected_type == "nic"
assert id_number == "991234567V"
assert name == "TEST CITIZEN"
print("ALL ASSERTIONS PASSED")
