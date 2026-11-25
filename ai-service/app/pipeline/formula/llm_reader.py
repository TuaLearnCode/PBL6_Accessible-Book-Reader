"""Đọc công thức tự nhiên bằng LLM (OpenAI), fallback Math Parser rule-based."""
from __future__ import annotations

from app.core.llm import ask_llm
from app.pipeline.formula.math_parser import read_math

SYSTEM = (
    "Bạn chuyển công thức toán (LaTeX hoặc ký hiệu) thành câu đọc tiếng Việt tự nhiên cho "
    "người khiếm thị nghe qua TTS. Chỉ trả về đúng câu đọc, không giải thích, không dùng ký hiệu. "
    "Đọc đúng thứ tự phép toán, nói rõ 'mở ngoặc/đóng ngoặc' khi cần để không mơ hồ."
)


class LlmMathReader:
    def read(self, expr: str) -> str:
        rule = read_math(expr)
        # Công thức ngắn, đơn giản: parser nội bộ đủ tốt, khỏi tốn một lần gọi API.
        if len(expr) <= 12:
            return rule
        out = ask_llm(f"Công thức: {expr}", SYSTEM, max_tokens=1500)
        return out or rule
