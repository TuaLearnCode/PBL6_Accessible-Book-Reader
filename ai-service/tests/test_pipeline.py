import pymupdf as fitz
import numpy as np

from app.pipeline.interfaces import OcrLine, Region
from app.pipeline.ordering import order_by_reading
from app.pipeline.orchestrator import Engines, elements_from_image, lines_to_regions, process_pdf_page
from app.pipeline.pdf.analyzer import analyze_pdf
from app.pipeline.table.table_pipeline import build_table, html_to_cells
from app.schemas.structured import Page


def test_analyze_text_layer(text_pdf):
    with fitz.open(text_pdf) as doc:
        a = analyze_pdf(doc)
    assert a.pdf_kind == "text_layer" and a.page_count == 2
    assert all(p.has_text_layer for p in a.pages)


def test_analyze_scan(scan_pdf):
    with fitz.open(scan_pdf) as doc:
        assert analyze_pdf(doc).pdf_kind == "scan"


def test_text_layer_page_structure(text_pdf):
    with fitz.open(text_pdf) as doc:
        page = process_pdf_page(doc, 1, Engines())
    assert page.status == "completed"
    types = [e.type for e in page.elements]
    assert types[0] == "title"
    assert "paragraph" in types and "formula" in types
    assert [e.reading_order for e in page.elements] == list(range(len(page.elements)))
    formula = next(e for e in page.elements if e.type == "formula")
    assert formula.spoken_text  # Math Parser đã sinh cách đọc
    assert all(0 <= e.bounding_box.x <= 1 for e in page.elements)


def test_scan_page_without_ocr_fails_gracefully(scan_pdf):
    with fitz.open(scan_pdf) as doc:
        page = process_pdf_page(doc, 1, Engines())
    assert page.status == "failed" and "OCR" in page.error


class FakeOcr:
    def read(self, image):
        return [
            OcrLine("Tieu de lon", (10, 10, 300, 70), 0.99),
            OcrLine("Day la mot doan van.", (10, 100, 300, 120), 0.95),
            OcrLine("Dong thu hai cua doan.", (10, 124, 300, 144), 0.95),
        ]


def test_scan_with_fake_ocr_groups_lines():
    img = np.full((200, 320, 3), 255, np.uint8)
    elements = elements_from_image(img, 1, Engines(ocr=FakeOcr()))
    assert [e.type for e in elements] == ["title", "paragraph"]
    assert "Dong thu hai" in elements[1].text


class FakeLayout:
    def analyze(self, image):
        return [
            Region("text", (10, 150, 100, 170), text="Sau", order=2),
            Region("table", (10, 50, 100, 140), table_cells=[["A", "B"], ["1", "2"]], order=1),
            Region("title", (10, 5, 100, 40), text="Dau", order=0),
        ]


def test_layout_engine_respects_order_and_builds_table():
    img = np.full((200, 120, 3), 255, np.uint8)
    elements = elements_from_image(img, 3, Engines(layout=FakeLayout()))
    assert [e.type for e in elements] == ["title", "table", "paragraph"]
    table = elements[1].table
    assert (table.rows, table.cols) == (2, 2)
    assert "2 hàng" in table.summary and "A, B" in table.summary


def test_two_column_reading_order():
    boxes = [(10, 10, 90, 30), (110, 10, 190, 30), (10, 50, 90, 70), (110, 50, 190, 70)]
    ordered = order_by_reading(boxes, lambda b: b, 200)
    assert ordered == [boxes[0], boxes[2], boxes[1], boxes[3]]


def test_html_table():
    assert html_to_cells("<table><tr><th>a</th><th>b</th></tr><tr><td>1</td><td>2</td></tr></table>") == [["a", "b"], ["1", "2"]]
    assert build_table([["x"], ["1", "2"]]).cols == 2


def test_lines_to_regions_empty():
    assert lines_to_regions([]) == []


def test_schema_serializes_camel_case():
    page = Page(page_number=1, width=1, height=1)
    assert "pageNumber" in page.model_dump(by_alias=True)
