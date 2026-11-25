"""Mô tả ảnh cắt một vùng của trang chụp (camera-mode trên điện thoại) bằng OpenAI.

App Android phân tích bố cục và OCR trên máy, chỉ gửi ảnh cắt của hình / biểu đồ / công thức / bảng lên đây
(qua Spring Boot). API key: OPENAI_API_KEY trong ai-service/.env (xem app/core/config.py).
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Literal

from app.core.llm import ask_llm, image_block, text_block
from app.pipeline.formula.llm_reader import LlmMathReader
from app.pipeline.vision.vision_llm import SYSTEM as VISION_SYSTEM

RegionKind = Literal["figure", "chart", "formula", "table"]

_PROMPTS: dict[str, str] = {
    "figure": "Đây là một hình minh hoạ trong trang sách. Hãy mô tả.",
    "chart": "Đây là biểu đồ. Hãy nêu loại biểu đồ, các trục và đơn vị, số liệu chính và xu hướng.",
    "table": (
        "Đây là một bảng trong trang sách. Viết 1-3 câu tổng quan: bảng nói về gì, các cột chính và số liệu "
        "hoặc xu hướng nổi bật. Không đọc lại từng ô."
    ),
}

FORMULA_SYSTEM = (
    "Bạn chép công thức toán trong ảnh sang LaTeX. Chỉ trả về đúng biểu thức LaTeX, không giải thích, "
    "không bọc trong $ hay ```."
)


@dataclass
class RegionDescription:
    text: str | None
    latex: str | None
    spoken_text: str | None


def _clean_latex(raw: str) -> str:
    s = raw.strip()
    s = re.sub(r"^```(?:latex)?\s*|\s*```$", "", s)
    return s.strip().strip("$").strip()


def describe_region(kind: RegionKind, image: bytes, mime: str = "image/jpeg") -> RegionDescription | None:
    """None nếu LLM không trả lời được (chưa có key, lỗi API, bị từ chối)."""
    if kind == "formula":
        raw = ask_llm([image_block(image, mime), text_block("Chép công thức này sang LaTeX.")], FORMULA_SYSTEM)
        if not raw:
            return None
        latex = _clean_latex(raw)
        spoken = LlmMathReader().read(latex) if latex else None
        return RegionDescription(text=latex or None, latex=latex or None, spoken_text=spoken)
    text = ask_llm([image_block(image, mime), text_block(_PROMPTS[kind])], VISION_SYSTEM)
    if not text:
        return None
    return RegionDescription(text=text, latex=None, spoken_text=text)
