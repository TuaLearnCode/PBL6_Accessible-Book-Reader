"""PaddleOCR 3.x: nhận dạng văn bản + bbox + confidence.

Import lười - nếu chưa cài `paddleocr` thì ném EngineUnavailable để orchestrator degrade.
Lưu ý: adapter viết theo API PaddleOCR 3.x (`PaddleOCR(...).predict`), cần kiểm chứng lại với
phiên bản cài thực tế (xem requirements-ocr.txt).
"""
from __future__ import annotations

import numpy as np

from app.pipeline.interfaces import EngineUnavailable, OcrLine


def _poly_to_box(poly) -> tuple[float, float, float, float]:
    arr = np.asarray(poly, dtype=float).reshape(-1, 2)
    return float(arr[:, 0].min()), float(arr[:, 1].min()), float(arr[:, 0].max()), float(arr[:, 1].max())


class PaddleOcrEngine:
    def __init__(self, lang: str = "vi"):
        try:
            from paddleocr import PaddleOCR
        except ImportError as exc:
            raise EngineUnavailable("Chưa cài paddleocr (pip install -r requirements-ocr.txt)") from exc
        self._ocr = PaddleOCR(
            lang=lang,
            use_doc_orientation_classify=False,
            use_doc_unwarping=False,
            use_textline_orientation=False,
            # Paddle 3.3.x + oneDNN lỗi "ConvertPirAttribute2RuntimeAttribute" trên CPU Windows.
            enable_mkldnn=False,
        )

    def read(self, image: np.ndarray) -> list[OcrLine]:
        lines: list[OcrLine] = []
        for res in self._ocr.predict(image):
            data = res.get("res", res) if hasattr(res, "get") else res
            texts = data.get("rec_texts", [])
            scores = data.get("rec_scores", [])
            polys = data.get("rec_polys", data.get("dt_polys", []))
            for text, score, poly in zip(texts, scores, polys):
                if str(text).strip():
                    lines.append(OcrLine(str(text), _poly_to_box(poly), float(score)))
        return lines
