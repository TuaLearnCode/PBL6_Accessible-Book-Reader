"""Render trang PDF / vùng của trang thành ảnh."""
from __future__ import annotations

import cv2
import pymupdf as fitz
import numpy as np


def _pix_to_bgr(pix: fitz.Pixmap) -> np.ndarray:
    arr = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
    if pix.n == 4:
        return cv2.cvtColor(arr, cv2.COLOR_RGBA2BGR)
    if pix.n == 1:
        return cv2.cvtColor(arr, cv2.COLOR_GRAY2BGR)
    return cv2.cvtColor(arr, cv2.COLOR_RGB2BGR)


def render_page(page: fitz.Page, dpi: int = 200) -> np.ndarray:
    pix = page.get_pixmap(dpi=dpi, alpha=False)
    return _pix_to_bgr(pix)


def render_clip(page: fitz.Page, rect: fitz.Rect, dpi: int = 150) -> np.ndarray:
    pix = page.get_pixmap(dpi=dpi, clip=rect, alpha=False)
    return _pix_to_bgr(pix)


def to_png(image: np.ndarray) -> bytes:
    ok, buf = cv2.imencode(".png", image)
    if not ok:
        raise ValueError("Không mã hoá được ảnh PNG")
    return buf.tobytes()
