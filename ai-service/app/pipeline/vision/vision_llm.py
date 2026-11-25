"""Mô tả hình/biểu đồ bằng Vision LLM (OpenAI)."""
from __future__ import annotations

from app.core.llm import ask_llm, image_block, text_block

SYSTEM = (
    "Bạn mô tả hình ảnh trong tài liệu cho người khiếm thị nghe bằng tiếng Việt. "
    "Viết ngắn gọn, tối đa 3 câu, chỉ nêu nội dung nhìn thấy; không đoán thêm. "
    "Với biểu đồ: nêu loại biểu đồ, trục/đơn vị và xu hướng chính. "
    "Với hình học: nêu các hình, ký hiệu và quan hệ nhìn rõ."
)

PLACEHOLDER = "Hình minh hoạ trong tài liệu (chưa có mô tả tự động)."


class LlmVision:
    def describe(self, png: bytes, hint: str = "image") -> str | None:
        prompt = {
            "chart": "Đây là biểu đồ. Hãy mô tả.",
            "geometry": "Đây là hình học. Hãy mô tả các hình, ký hiệu và quan hệ.",
        }.get(hint, "Hãy mô tả hình này.")
        return ask_llm([image_block(png), text_block(prompt)], SYSTEM)


class PlaceholderVision:
    def describe(self, png: bytes, hint: str = "image") -> str | None:
        return None
