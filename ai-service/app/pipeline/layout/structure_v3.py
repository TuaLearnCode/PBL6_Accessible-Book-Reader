"""PP-StructureV3: phân loại vùng (tiêu đề, đoạn, bảng, hình, công thức) + reading order.

Import lười; adapter viết theo PaddleOCR 3.x (`PPStructureV3().predict`) và đọc kết quả phòng thủ
(`parsing_res_list` với block_label/block_bbox/block_content). Cần kiểm chứng với bản cài thực tế.
"""
from __future__ import annotations

import numpy as np

from app.pipeline.interfaces import EngineUnavailable, Region
from app.pipeline.table.table_pipeline import html_to_cells

_LABEL_MAP = {
    "doc_title": "title", "paragraph_title": "title", "title": "title",
    "text": "text", "content": "text", "abstract": "text", "reference": "text",
    "footnote": "text", "aside_text": "text", "figure_title": "text", "table_title": "text",
    "formula": "formula", "display_formula": "formula", "inline_formula": "formula",
    "table": "table",
    "image": "figure", "figure": "figure", "chart": "figure",
}
_SKIP = {"header", "footer", "number", "seal", "header_image", "footer_image", "formula_number"}


class StructureV3Engine:
    def __init__(self) -> None:
        try:
            from paddleocr import PPStructureV3
        except ImportError as exc:
            raise EngineUnavailable("Chưa cài paddleocr[doc-parser] (pip install -r requirements-ocr.txt)") from exc
        self._pipe = PPStructureV3(
            use_doc_orientation_classify=False,
            use_doc_unwarping=False,
            # Paddle 3.3.x + oneDNN lỗi "ConvertPirAttribute2RuntimeAttribute" trên CPU Windows.
            enable_mkldnn=False,
        )

    def analyze(self, image: np.ndarray) -> list[Region]:
        regions: list[Region] = []
        for res in self._pipe.predict(image):
            data = getattr(res, "json", res)
            data = data.get("res", data) if hasattr(data, "get") else data
            for i, blk in enumerate(data.get("parsing_res_list", [])):
                get = blk.get if hasattr(blk, "get") else (lambda k, d=None, b=blk: getattr(b, k, d))
                raw = str(get("block_label", get("label", "text")))
                if raw in _SKIP:
                    continue
                label = _LABEL_MAP.get(raw, "text")
                bbox = tuple(float(v) for v in get("block_bbox", get("bbox", (0, 0, 0, 0))))
                content = get("block_content", get("content", "")) or ""
                order = get("block_order", get("index", None))
                region = Region(label=label, bbox=bbox, order=order if order is not None else i)  # type: ignore[arg-type]
                if label == "table":
                    region.table_cells = html_to_cells(content) or None
                elif label == "formula":
                    region.latex = content.strip().strip("$") or None
                    region.text = region.latex
                elif label != "figure":
                    region.text = content.strip()
                regions.append(region)
        return regions
