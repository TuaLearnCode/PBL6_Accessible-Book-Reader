"""Trích xuất trực tiếp từ text layer của PDF (không cần OCR)."""
from __future__ import annotations

import statistics
from dataclasses import dataclass, field

import pymupdf as fitz

STRONG_MATH = set("∑∫√≤≥≠≈∞∂±×÷²³∈∉⊂∪∩∀∃")
MIN_IMAGE_PT = 30  # bỏ qua ảnh trang trí quá nhỏ


@dataclass
class RawBlock:
    kind: str  # title | paragraph | formula | table | figure
    bbox: tuple[float, float, float, float]  # điểm PDF (pt)
    text: str = ""
    cells: list[list[str]] = field(default_factory=list)


def looks_like_formula(text: str) -> bool:
    t = text.strip()
    if not t or len(t) > 120:
        return False
    words = [w for w in t.replace("=", " ").split() if sum(c.isalpha() for c in w) >= 4]
    strong = sum(1 for c in t if c in STRONG_MATH)
    if strong >= 1 and len(words) <= 2:
        return True
    return "=" in t and len(t) <= 60 and len(words) <= 1


def _overlap(a: tuple[float, float, float, float], b: tuple[float, float, float, float]) -> float:
    ix = max(0.0, min(a[2], b[2]) - max(a[0], b[0]))
    iy = max(0.0, min(a[3], b[3]) - max(a[1], b[1]))
    area = max(1e-6, (a[2] - a[0]) * (a[3] - a[1]))
    return ix * iy / area


def extract_blocks(page: fitz.Page) -> list[RawBlock]:
    data = page.get_text("dict")
    tables: list[RawBlock] = []
    try:
        for tb in page.find_tables().tables:
            cells = [[(c or "").strip() for c in row] for row in tb.extract()]
            if cells and any(any(c for c in row) for row in cells):
                tables.append(RawBlock("table", tuple(tb.bbox), cells=cells))
    except Exception:  # find_tables không có/ lỗi: bỏ qua, vẫn đọc text bình thường
        tables = []

    text_blocks: list[tuple[RawBlock, float, bool]] = []
    sizes: list[float] = []
    figures: list[RawBlock] = []
    for blk in data.get("blocks", []):
        bbox = tuple(blk["bbox"])
        if blk["type"] == 1:
            if bbox[2] - bbox[0] >= MIN_IMAGE_PT and bbox[3] - bbox[1] >= MIN_IMAGE_PT:
                figures.append(RawBlock("figure", bbox))
            continue
        spans = [s for ln in blk.get("lines", []) for s in ln.get("spans", [])]
        text = " ".join(
            "".join(s["text"] for s in ln.get("spans", [])).strip() for ln in blk.get("lines", [])
        ).strip()
        if not text or not spans:
            continue
        if any(_overlap(bbox, t.bbox) > 0.6 for t in tables):
            continue  # nội dung nằm trong bảng
        size = max(s["size"] for s in spans)
        bold = all(bool(s["flags"] & 16) for s in spans)
        sizes.extend(s["size"] for s in spans for _ in range(max(1, len(s["text"]) // 10)))
        text_blocks.append((RawBlock("paragraph", bbox, text=text), size, bold))

    body = statistics.median(sizes) if sizes else 11.0
    out: list[RawBlock] = []
    for blk, size, bold in text_blocks:
        short = len(blk.text) <= 150
        if short and (size >= body * 1.25 or (bold and size >= body * 1.05 and len(blk.text) <= 90)):
            blk.kind = "title"
        elif looks_like_formula(blk.text):
            blk.kind = "formula"
        out.append(blk)
    return out + tables + figures
