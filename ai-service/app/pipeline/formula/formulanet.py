"""PP-FormulaNet: ảnh công thức -> LaTeX. Import lười; cần kiểm chứng với phiên bản paddleocr cài thực tế."""
from __future__ import annotations

import numpy as np

from app.pipeline.interfaces import EngineUnavailable


class FormulaNetEngine:
    def __init__(self, model_name: str = "PP-FormulaNet-L"):
        try:
            from paddleocr import FormulaRecognition
        except ImportError as exc:
            raise EngineUnavailable("Chưa cài paddleocr (PP-FormulaNet)") from exc
        self._model = FormulaRecognition(model_name=model_name, enable_mkldnn=False)

    def to_latex(self, crop: np.ndarray) -> str | None:
        for res in self._model.predict(input=crop, batch_size=1):
            data = res.get("res", res) if hasattr(res, "get") else res
            latex = data.get("rec_formula")
            if latex:
                return str(latex).strip().strip("$")
        return None
