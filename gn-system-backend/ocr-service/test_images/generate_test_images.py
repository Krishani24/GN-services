"""
Generates synthetic test images for manual verification of the OCR service.
Never use a real citizen's ID photo here — these are rendered from scratch
with fake placeholder data using OpenCV (already a service dependency, so no
extra dependency like Pillow is needed just for test fixtures).
"""
import os

import cv2
import numpy as np

OUT_DIR = os.path.dirname(os.path.abspath(__file__))


def make_nic_image(path):
    img = np.full((500, 800, 3), 235, dtype=np.uint8)
    lines = [
        "DEMOCRATIC SOCIALIST REPUBLIC OF SRI LANKA",
        "NATIONAL IDENTITY CARD",
        "",
        "NAME: TEST CITIZEN",
        "NIC: 991234567V",
        "DATE OF BIRTH: 1999-05-12",
    ]
    y = 80
    for line in lines:
        cv2.putText(img, line, (40, y), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (0, 0, 0), 2, cv2.LINE_AA)
        y += 60
    cv2.imwrite(path, img)


def make_garbage_image(path):
    rng = np.random.default_rng(42)
    noise = rng.integers(0, 256, size=(300, 300, 3), dtype=np.uint8)
    cv2.imwrite(path, noise)


def make_not_an_image(path):
    with open(path, "wb") as f:
        f.write(b"this is not image data, just random bytes \x00\x01\x02")


if __name__ == "__main__":
    make_nic_image(os.path.join(OUT_DIR, "synthetic_nic.png"))
    make_garbage_image(os.path.join(OUT_DIR, "garbage_noise.png"))
    make_not_an_image(os.path.join(OUT_DIR, "not_an_image.png"))
    print("Generated test images in", OUT_DIR)
