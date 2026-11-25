"""Interface (Protocol) cho mọi engine để có thể thay model mà không đụng orchestrator."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol

import numpy as np

# bbox pixel: (x0, y0, x1, y1)
Box = tuple[float, float, float, float]


class EngineUnavailable(RuntimeError):
    """Engine chưa được cài hoặc chưa cấu hình (vd. thiếu PaddleOCR / API key)."""


@dataclass
class OcrLine:
    text: str
    bbox: Box
    confidence: float


@dataclass
class Region:
    """Vùng nội dung do layout engine trả về."""

    label: str  # title | text | formula | table | figure
    bbox: Box
    text: str | None = None
    confidence: float | None = None
    order: int | None = None
    table_cells: list[list[str]] | None = None
    latex: str | None = None


class OcrEngine(Protocol):
    def read(self, image: np.ndarray) -> list[OcrLine]: ...


class LayoutEngine(Protocol):
    def analyze(self, image: np.ndarray) -> list[Region]: ...


class FormulaEngine(Protocol):
    def to_latex(self, crop: np.ndarray) -> str | None: ...


class TableEngine(Protocol):
    def parse(self, crop: np.ndarray) -> list[list[str]]: ...


class VisionDescriber(Protocol):
    def describe(self, png: bytes, hint: str) -> str | None: ...


class MathReader(Protocol):
    def read(self, expr: str) -> str: ...


class Summarizer(Protocol):
    def summarize(self, text: str) -> str | None: ...
