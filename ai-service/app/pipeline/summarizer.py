"""Tóm tắt nội dung một trang (OpenAI), fallback lấy các câu đầu."""
from __future__ import annotations

import re

from app.core.llm import ask_llm
from app.schemas.structured import Element

SYSTEM = (
    "Bạn tóm tắt một trang tài liệu cho người khiếm thị nghe bằng tiếng Việt: 2-4 câu, nêu ý chính, "
    "nhắc có công thức/bảng/hình nếu có. Chỉ dùng thông tin có trong trang, không thêm kiến thức ngoài. "
    "Chỉ trả về bản tóm tắt."
)


def page_text(elements: list[Element]) -> str:
    parts: list[str] = []
    for el in sorted(elements, key=lambda e: e.reading_order):
        spoken = el.spoken_text or el.text
        if el.type == "formula" and spoken:
            parts.append(f"[công thức] {spoken}")
        elif el.type == "table":
            parts.append("[bảng] " + (el.table.summary if el.table and el.table.summary else ""))
        elif el.type in ("figure", "geometry"):
            desc = (el.figure.description if el.figure else None) or (
                el.geometry.description if el.geometry else None
            )
            parts.append("[hình] " + (desc or ""))
        elif spoken:
            parts.append(spoken)
    return "\n".join(p for p in parts if p.strip())


def fallback_summary(text: str, max_sentences: int = 3) -> str:
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", text) if s.strip()]
    return " ".join(sentences[:max_sentences]) or "Trang này chưa có nội dung để tóm tắt."


def summarize_elements(elements: list[Element]) -> str:
    text = page_text(elements)
    if not text.strip():
        return "Trang này chưa có nội dung để tóm tắt."
    return ask_llm(text[:12000], SYSTEM, max_tokens=1500) or fallback_summary(text)
