"""Bảng: chuẩn hoá ô, sinh mô tả tổng quát, và nhận dạng ô từ ảnh bằng lưới đường kẻ + OCR."""
from __future__ import annotations

from html.parser import HTMLParser

import cv2
import numpy as np

from app.pipeline.interfaces import EngineUnavailable, OcrEngine
from app.schemas.structured import TableData


def build_table(cells: list[list[str]]) -> TableData:
    cols = max((len(r) for r in cells), default=0)
    norm = [[(c or "").strip() for c in r] + [""] * (cols - len(r)) for r in cells]
    return TableData(rows=len(norm), cols=cols, cells=norm, summary=summarize_table(norm))


def summarize_table(cells: list[list[str]]) -> str:
    if not cells:
        return "Bảng trống."
    rows, cols = len(cells), len(cells[0]) if cells[0] else 0
    header = [c for c in cells[0] if c]
    text = f"Bảng có {rows} hàng, {cols} cột."
    if header and rows > 1:
        text += " Tiêu đề các cột: " + ", ".join(header) + "."
    return text


class _HtmlTable(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.rows: list[list[str]] = []
        self._cur: list[str] | None = None
        self._buf: list[str] | None = None

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self._cur = []
        elif tag in ("td", "th"):
            self._buf = []

    def handle_endtag(self, tag):
        if tag in ("td", "th") and self._cur is not None and self._buf is not None:
            self._cur.append("".join(self._buf).strip())
            self._buf = None
        elif tag == "tr" and self._cur is not None:
            self.rows.append(self._cur)
            self._cur = None

    def handle_data(self, data):
        if self._buf is not None:
            self._buf.append(data)


def html_to_cells(html: str) -> list[list[str]]:
    p = _HtmlTable()
    p.feed(html)
    return p.rows


class GridTableEngine:
    """Tìm lưới hàng/cột bằng morphology rồi OCR từng ô (dùng khi layout engine không trả ô)."""

    def __init__(self, ocr: OcrEngine | None):
        self.ocr = ocr

    def parse(self, crop: np.ndarray) -> list[list[str]]:
        if self.ocr is None:
            raise EngineUnavailable("Cần OCR engine để đọc nội dung ô của bảng")
        gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
        bw = cv2.adaptiveThreshold(~gray, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY, 15, -2)
        h, w = bw.shape
        horiz = cv2.morphologyEx(bw, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (max(20, w // 15), 1)))
        vert = cv2.morphologyEx(bw, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, max(20, h // 15))))
        ys = _line_positions(horiz.sum(axis=1), w)
        xs = _line_positions(vert.sum(axis=0), h)
        if len(ys) < 2 or len(xs) < 2:
            return [[ln.text for ln in self.ocr.read(crop)]] if self.ocr else []
        rows: list[list[str]] = []
        for y0, y1 in zip(ys, ys[1:]):
            row = []
            for x0, x1 in zip(xs, xs[1:]):
                cell = crop[y0 + 2 : y1 - 1, x0 + 2 : x1 - 1]
                if cell.size == 0 or cell.shape[0] < 6 or cell.shape[1] < 6:
                    row.append("")
                    continue
                row.append(" ".join(ln.text for ln in self.ocr.read(cell)).strip())
            rows.append(row)
        return rows


def _line_positions(profile: np.ndarray, length: int) -> list[int]:
    """Gom các đỉnh liên tiếp của histogram thành vị trí đường kẻ."""
    thr = 0.5 * length * 255
    idx = np.where(profile > thr)[0]
    if idx.size == 0:
        return []
    groups: list[list[int]] = [[int(idx[0])]]
    for v in idx[1:]:
        if v - groups[-1][-1] <= 3:
            groups[-1].append(int(v))
        else:
            groups.append([int(v)])
    return [int(sum(g) / len(g)) for g in groups]
