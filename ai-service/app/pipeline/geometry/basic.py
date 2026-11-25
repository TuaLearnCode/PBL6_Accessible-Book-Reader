"""Hình học mức cơ bản: nhận diện hình đơn giản bằng OpenCV, chỉ khẳng định khi đủ tin cậy."""
from __future__ import annotations

import math
import re
from dataclasses import dataclass, field

import cv2
import numpy as np

MIN_CONFIDENCE = 0.6
RELATION_CONFIDENCE = 0.75


@dataclass
class GeometryResult:
    shapes: list[str] = field(default_factory=list)
    relations: list[str] = field(default_factory=list)
    labels: list[str] = field(default_factory=list)
    confidence: float = 0.0

    def description(self) -> str:
        if not self.shapes:
            return ""
        text = "Hình học gồm: " + ", ".join(self.shapes) + "."
        if self.labels:
            text += " Các điểm/nhãn: " + ", ".join(self.labels) + "."
        if self.relations:
            text += " " + "; ".join(self.relations) + "."
        return text


def _angle(p0, p1, p2) -> float:
    a = np.array(p0) - np.array(p1)
    b = np.array(p2) - np.array(p1)
    cos = float(np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-9))
    return math.degrees(math.acos(max(-1.0, min(1.0, cos))))


def _classify(cnt: np.ndarray) -> tuple[str, float] | None:
    area = cv2.contourArea(cnt)
    peri = cv2.arcLength(cnt, True)
    if peri == 0 or area == 0:
        return None
    approx = cv2.approxPolyDP(cnt, 0.03 * peri, True)
    n = len(approx)
    circ = 4 * math.pi * area / (peri * peri)
    if circ > 0.85 and n > 6:
        return "hình tròn", min(1.0, circ)
    pts = [tuple(p[0]) for p in approx]
    if n == 3:
        angles = [_angle(pts[i - 1], pts[i], pts[(i + 1) % 3]) for i in range(3)]
        if any(abs(a - 90) < 8 for a in angles):
            return "tam giác vuông", 0.8
        sides = [np.linalg.norm(np.array(pts[i]) - np.array(pts[(i + 1) % 3])) for i in range(3)]
        if max(sides) - min(sides) < 0.12 * max(sides):
            return "tam giác đều", 0.75
        return "tam giác", 0.8
    if n == 4:
        x, y, w, h = cv2.boundingRect(approx)
        rect_fill = area / (w * h + 1e-9)
        if rect_fill > 0.85:
            return ("hình vuông", 0.8) if 0.9 < w / h < 1.1 else ("hình chữ nhật", 0.8)
        return "tứ giác", 0.65
    if n == 5:
        return "ngũ giác", 0.6
    if n == 6:
        return "lục giác", 0.6
    return None


def analyze_geometry(image: np.ndarray, ocr_labels: list[str] | None = None) -> GeometryResult | None:
    """Trả None nếu ảnh không giống hình học (ảnh chụp, biểu đồ nhiều màu...)."""
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    hsv = cv2.cvtColor(image, cv2.COLOR_BGR2HSV)
    if hsv[..., 1].mean() > 40:  # nhiều màu -> ảnh/biểu đồ, không phải hình vẽ nét
        return None
    _, bw = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
    bw = cv2.dilate(bw, np.ones((3, 3), np.uint8))
    contours, _ = cv2.findContours(bw, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    h, w = gray.shape
    found: list[tuple[str, float, tuple[int, int, int, int]]] = []
    for c in contours:
        if cv2.contourArea(c) < 0.03 * h * w:
            continue
        res = _classify(c)
        if res and res[1] >= MIN_CONFIDENCE:
            found.append((res[0], res[1], cv2.boundingRect(c)))
    if not found:
        return None
    result = GeometryResult(
        shapes=[f[0] for f in found],
        confidence=sum(f[1] for f in found) / len(found),
        labels=sorted({t for t in (ocr_labels or []) if re.fullmatch(r"[A-Z]'?", t)}),
    )
    if result.confidence >= RELATION_CONFIDENCE:
        for i, (na, _, a) in enumerate(found):
            for j, (nb, _, b) in enumerate(found):
                if i != j and a[0] >= b[0] and a[1] >= b[1] and a[0] + a[2] <= b[0] + b[2] and a[1] + a[3] <= b[1] + b[3]:
                    result.relations.append(f"{na} nằm trong {nb}")
    return result
