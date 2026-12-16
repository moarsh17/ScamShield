"""QR decoding with OpenCV. Returns the raw QR text, or None if no QR could be read."""
from __future__ import annotations

import cv2
import numpy as np


def _load(image_bytes: bytes):
    arr = np.frombuffer(image_bytes, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_UNCHANGED)
    if img is None:
        return None
    if img.ndim == 2:
        return cv2.cvtColor(img, cv2.COLOR_GRAY2BGR)
    if img.shape[2] == 4:  # transparent PNG: put it on white, else the background turns black
        alpha = img[:, :, 3:4].astype(np.float32) / 255.0
        rgb = img[:, :, :3].astype(np.float32)
        img = (rgb * alpha + 255.0 * (1 - alpha)).astype(np.uint8)
    return img


def _variants(img):
    yield img
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    yield gray
    h, w = gray.shape[:2]
    if max(h, w) > 1600:  # big phone photos: try smaller first
        scale = 1200 / max(h, w)
        yield cv2.resize(gray, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
    if max(h, w) < 2000:
        yield cv2.resize(gray, (w * 2, h * 2), interpolation=cv2.INTER_CUBIC)
    yield cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[1]


def decode_qr(image_bytes: bytes) -> str | None:
    img = _load(image_bytes)
    if img is None:
        return None
    detector = cv2.QRCodeDetector()
    for variant in _variants(img):
        try:
            data, _, _ = detector.detectAndDecode(variant)
        except cv2.error:
            data = ""
        if data:
            return data
    # Newer OpenCV has a more robust detector; try it last.
    aruco = getattr(cv2, "QRCodeDetectorAruco", None)
    if aruco is not None:
        try:
            data, _, _ = aruco().detectAndDecode(img)
            if data:
                return data
        except cv2.error:
            pass
    return None
