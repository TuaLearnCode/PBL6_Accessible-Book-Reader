"""Điều phối xử lý một trang PDF: text layer -> trích trực tiếp; trang scan -> OCR + layout;
từng vùng đặc biệt (công thức, bảng, hình, hình học) được chuyển sang pipeline riêng."""
from __future__ import annotations

import logging
import statistics
from dataclasses import dataclass, field

import pymupdf as fitz
import numpy as np

from app.pipeline.formula.math_parser import RuleMathReader
from app.pipeline.geometry.basic import analyze_geometry
from app.pipeline.interfaces import (
    EngineUnavailable,
    FormulaEngine,
    LayoutEngine,
    MathReader,
    OcrEngine,
    OcrLine,
    Region,
    TableEngine,
    VisionDescriber,
)
from app.pipeline.ordering import order_by_reading
from app.pipeline.pdf.analyzer import page_has_text_layer
from app.pipeline.pdf.renderer import render_clip, render_page, to_png
from app.pipeline.pdf.text_extractor import RawBlock, extract_blocks, looks_like_formula
from app.pipeline.table.table_pipeline import build_table
from app.pipeline.vision.vision_llm import PLACEHOLDER, PlaceholderVision
from app.schemas.structured import BoundingBox, Element, FigureData, GeometryData, Page

log = logging.getLogger(__name__)


@dataclass
class Engines:
    ocr: OcrEngine | None = None
    layout: LayoutEngine | None = None
    formula: FormulaEngine | None = None
    table: TableEngine | None = None
    vision: VisionDescriber = field(default_factory=PlaceholderVision)
    math: MathReader = field(default_factory=RuleMathReader)


def _norm(bbox: tuple[float, float, float, float], w: float, h: float) -> BoundingBox:
    x0, y0, x1, y1 = bbox
    clamp = lambda v: max(0.0, min(1.0, v))  # noqa: E731
    return BoundingBox(x=clamp(x0 / w), y=clamp(y0 / h), w=clamp((x1 - x0) / w), h=clamp((y1 - y0) / h))


def _crop(image: np.ndarray, bbox: tuple[float, float, float, float]) -> np.ndarray:
    h, w = image.shape[:2]
    x0, y0, x1, y1 = (int(max(0, v)) for v in bbox)
    return image[y0 : min(h, max(y1, y0 + 1)), x0 : min(w, max(x1, x0 + 1))]


class _Builder:
    """Gán readingOrder / elementId tuần tự."""

    def __init__(self, page_number: int):
        self.page_number = page_number
        self.elements: list[Element] = []

    def add(self, type_: str, **kw) -> Element:
        order = len(self.elements)
        el = Element(element_id=f"p{self.page_number}-e{order}", type=type_, reading_order=order, **kw)
        self.elements.append(el)
        return el


# ---------- xử lý từng loại vùng (dùng chung cho text-layer và scan) ----------

def _add_formula(b: _Builder, e: Engines, text: str | None, crop: np.ndarray | None, bbox, conf=None, latex=None):
    if not latex and crop is not None and e.formula is not None:
        try:
            latex = e.formula.to_latex(crop)
        except EngineUnavailable:
            latex = None
    expr = latex or text or ""
    spoken = e.math.read(expr) if expr else None
    b.add("formula", text=text or latex, latex=latex, spoken_text=spoken, bounding_box=bbox, confidence=conf)


def _add_table(b: _Builder, e: Engines, cells: list[list[str]] | None, crop: np.ndarray | None, bbox, conf=None):
    if not cells and crop is not None and e.table is not None:
        try:
            cells = e.table.parse(crop)
        except EngineUnavailable:
            cells = None
    data = build_table(cells or [])
    b.add("table", text=data.summary, spoken_text=data.summary, table=data, bounding_box=bbox, confidence=conf)


def _add_figure(b: _Builder, e: Engines, crop: np.ndarray | None, bbox, conf=None, ocr_labels=None):
    if crop is None or crop.size == 0:
        b.add("figure", figure=FigureData(kind="image", description=PLACEHOLDER), spoken_text=PLACEHOLDER, bounding_box=bbox)
        return
    geo = analyze_geometry(crop, ocr_labels)
    png = to_png(crop)
    if geo is not None:
        desc = e.vision.describe(png, "geometry") or geo.description()
        b.add(
            "geometry",
            text=desc,
            spoken_text=desc,
            geometry=GeometryData(shapes=geo.shapes, relations=geo.relations, description=desc),
            figure=FigureData(kind="geometry", description=desc),
            bounding_box=bbox,
            confidence=geo.confidence,
        )
        return
    desc = e.vision.describe(png, "image") or PLACEHOLDER
    b.add("figure", text=desc, spoken_text=desc, figure=FigureData(kind="image", description=desc), bounding_box=bbox, confidence=conf)


# ---------- PDF có text layer ----------

def _from_text_layer(page: fitz.Page, page_number: int, e: Engines, dpi: int) -> list[Element]:
    w, h = page.rect.width, page.rect.height
    blocks = order_by_reading(extract_blocks(page), lambda blk: blk.bbox, w)
    b = _Builder(page_number)
    for blk in blocks:
        bbox = _norm(blk.bbox, w, h)
        if blk.kind in ("title", "paragraph"):
            b.add(blk.kind, text=blk.text, spoken_text=blk.text, bounding_box=bbox)
        elif blk.kind == "formula":
            crop = render_clip(page, fitz.Rect(blk.bbox), dpi=150) if e.formula else None
            _add_formula(b, e, blk.text, crop, bbox)
        elif blk.kind == "table":
            _add_table(b, e, blk.cells, None, bbox)
        elif blk.kind == "figure":
            _add_figure(b, e, render_clip(page, fitz.Rect(blk.bbox), dpi=150), bbox)
    return b.elements


# ---------- ảnh trang (PDF scan) ----------
# Camera-mode không còn đi qua AI service: app Android tự phát hiện trang và chạy PaddleOCR trên máy.

def lines_to_regions(lines: list[OcrLine]) -> list[Region]:
    """Gom dòng OCR thành đoạn; dùng khi chỉ có OCR (không có layout engine)."""
    if not lines:
        return []
    lines = sorted(lines, key=lambda ln: (ln.bbox[1], ln.bbox[0]))
    heights = [ln.bbox[3] - ln.bbox[1] for ln in lines]
    med = statistics.median(heights) or 1.0
    groups: list[list[OcrLine]] = [[lines[0]]]
    for ln in lines[1:]:
        prev = groups[-1][-1]
        gap = ln.bbox[1] - prev.bbox[3]
        overlap_x = min(ln.bbox[2], prev.bbox[2]) - max(ln.bbox[0], prev.bbox[0])
        if gap < 0.8 * med and overlap_x > 0:
            groups[-1].append(ln)
        else:
            groups.append([ln])
    regions: list[Region] = []
    for g in groups:
        text = " ".join(ln.text for ln in g).strip()
        bbox = (min(l.bbox[0] for l in g), min(l.bbox[1] for l in g), max(l.bbox[2] for l in g), max(l.bbox[3] for l in g))
        avg_h = statistics.mean(l.bbox[3] - l.bbox[1] for l in g)
        conf = statistics.mean(l.confidence for l in g)
        if len(g) == 1 and len(text) <= 100 and avg_h >= 1.3 * med:
            label = "title"
        elif looks_like_formula(text):
            label = "formula"
        else:
            label = "text"
        regions.append(Region(label=label, bbox=bbox, text=text, confidence=conf))
    return regions


def elements_from_image(image: np.ndarray, page_number: int, e: Engines) -> list[Element]:
    """Ảnh một trang PDF scan -> danh sách element (OCR/layout + pipeline vùng đặc biệt)."""
    h, w = image.shape[:2]
    ocr_labels: list[str] | None = None
    if e.layout is not None:
        regions = e.layout.analyze(image)
        if regions and all(r.order is not None for r in regions):
            regions = sorted(regions, key=lambda r: r.order)  # type: ignore[arg-type,return-value]
        else:
            regions = order_by_reading(regions, lambda r: r.bbox, w)
    elif e.ocr is not None:
        lines = e.ocr.read(image)
        ocr_labels = [ln.text.strip() for ln in lines]
        regions = order_by_reading(lines_to_regions(lines), lambda r: r.bbox, w)
    else:
        raise EngineUnavailable("Chưa cài OCR/Layout engine (PaddleOCR, PP-StructureV3) nên chưa đọc được trang scan")

    b = _Builder(page_number)
    for r in regions:
        bbox = _norm(r.bbox, w, h)
        crop = _crop(image, r.bbox)
        text = (r.text or "").strip()
        if r.label in ("title", "text") and not text and e.ocr is not None:
            text = " ".join(ln.text for ln in e.ocr.read(crop)).strip()
        if r.label == "title" and text:
            b.add("title", text=text, spoken_text=text, bounding_box=bbox, confidence=r.confidence)
        elif r.label == "formula":
            _add_formula(b, e, text or None, crop, bbox, r.confidence, r.latex)
        elif r.label == "table":
            _add_table(b, e, r.table_cells, crop, bbox, r.confidence)
        elif r.label == "figure":
            _add_figure(b, e, crop, bbox, r.confidence, ocr_labels)
        elif text:
            b.add("paragraph", text=text, spoken_text=text, bounding_box=bbox, confidence=r.confidence)
    return b.elements


# ---------- API của orchestrator ----------

def process_pdf_page(doc: fitz.Document, page_number: int, e: Engines, dpi: int = 200) -> Page:
    page = doc[page_number - 1]
    w, h = page.rect.width, page.rect.height
    try:
        if page_has_text_layer(page):
            elements = _from_text_layer(page, page_number, e, dpi)
        else:
            elements = elements_from_image(render_page(page, dpi), page_number, e)
        return Page(page_number=page_number, width=w, height=h, elements=elements)
    except EngineUnavailable as exc:
        return Page(page_number=page_number, width=w, height=h, status="failed", error=str(exc))
    except Exception as exc:  # lỗi 1 trang không được làm hỏng cả tài liệu
        log.exception("Xử lý trang %s lỗi", page_number)
        return Page(page_number=page_number, width=w, height=h, status="failed", error=f"{type(exc).__name__}: {exc}")
