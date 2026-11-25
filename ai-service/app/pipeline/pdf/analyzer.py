"""Phân tích loại PDF bằng PyMuPDF: có text layer hay là PDF scan."""
from __future__ import annotations

import pymupdf as fitz  # PyMuPDF

from app.schemas.structured import PdfAnalysis, PdfKind, PdfPageInfo

MIN_TEXT_CHARS = 20


def page_has_text_layer(page: fitz.Page) -> bool:
    return len(page.get_text("text").strip()) >= MIN_TEXT_CHARS


def classify(flags: list[bool]) -> PdfKind:
    if flags and all(flags):
        return "text_layer"
    if not any(flags):
        return "scan"
    return "mixed"


def analyze_pdf(doc: fitz.Document) -> PdfAnalysis:
    pages = [
        PdfPageInfo(page_number=i + 1, has_text_layer=page_has_text_layer(doc[i]))
        for i in range(doc.page_count)
    ]
    return PdfAnalysis(
        pdf_kind=classify([p.has_text_layer for p in pages]),
        page_count=doc.page_count,
        pages=pages,
    )
