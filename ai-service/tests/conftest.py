import sys
from pathlib import Path

import pymupdf as fitz
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


@pytest.fixture
def text_pdf(tmp_path) -> Path:
    """PDF 2 trang có text layer: tiêu đề, đoạn văn, công thức."""
    doc = fitz.open()
    p1 = doc.new_page()
    p1.insert_text((72, 90), "Chuong 1: Phuong trinh bac hai", fontsize=24)
    p1.insert_text(
        (72, 140),
        "Phuong trinh bac hai la phuong trinh co dang a x binh phuong cong b x cong c bang khong.",
        fontsize=11,
    )
    p1.insert_text((72, 190), "x = (-b ± √(b² - 4ac)) / 2a", fontsize=11)
    p2 = doc.new_page()
    p2.insert_text((72, 90), "Trang hai co noi dung van ban khac de kiem tra text layer.", fontsize=11)
    path = tmp_path / "text.pdf"
    doc.save(path)
    doc.close()
    return path


@pytest.fixture
def scan_pdf(tmp_path) -> Path:
    """PDF chỉ có ảnh (không text layer) - giả lập PDF scan."""
    import cv2
    import numpy as np

    img = np.full((600, 400, 3), 255, np.uint8)
    cv2.rectangle(img, (50, 50), (350, 300), (0, 0, 0), 3)
    ok, png = cv2.imencode(".png", img)
    doc = fitz.open()
    page = doc.new_page(width=400, height=600)
    page.insert_image(page.rect, stream=png.tobytes())
    path = tmp_path / "scan.pdf"
    doc.save(path)
    doc.close()
    return path
