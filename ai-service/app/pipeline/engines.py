"""Khởi tạo engine mặc định; thiếu thư viện/key thì bỏ qua engine đó (degrade)."""
from __future__ import annotations

import logging
from functools import lru_cache

from app.core.llm import llm_available
from app.pipeline.formula.llm_reader import LlmMathReader
from app.pipeline.formula.math_parser import RuleMathReader
from app.pipeline.interfaces import EngineUnavailable
from app.pipeline.orchestrator import Engines
from app.pipeline.table.table_pipeline import GridTableEngine
from app.pipeline.vision.vision_llm import LlmVision, PlaceholderVision

log = logging.getLogger(__name__)


def _try(factory, name: str):
    try:
        return factory()
    except EngineUnavailable as exc:
        log.warning("Engine %s không khả dụng: %s", name, exc)
    except Exception:
        log.exception("Engine %s khởi tạo lỗi", name)
    return None


@lru_cache
def get_engines() -> Engines:
    from app.pipeline.formula.formulanet import FormulaNetEngine
    from app.pipeline.layout.structure_v3 import StructureV3Engine
    from app.pipeline.ocr.paddle_ocr import PaddleOcrEngine

    ocr = _try(PaddleOcrEngine, "PaddleOCR")
    return Engines(
        ocr=ocr,
        layout=_try(StructureV3Engine, "PP-StructureV3"),
        formula=_try(FormulaNetEngine, "PP-FormulaNet"),
        table=GridTableEngine(ocr) if ocr else None,
        vision=LlmVision() if llm_available() else PlaceholderVision(),
        math=LlmMathReader() if llm_available() else RuleMathReader(),
    )
