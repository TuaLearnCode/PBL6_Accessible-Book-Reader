"""Structured Document - hợp đồng dữ liệu duy nhất giữa ai-service, Backend và Android.

JSON dùng camelCase. Tọa độ boundingBox chuẩn hoá 0..1 theo kích thước trang.
"""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator
from pydantic.alias_generators import to_camel

ElementType = Literal["title", "paragraph", "formula", "table", "figure", "geometry"]
PdfKind = Literal["text_layer", "scan", "mixed"]
PageState = Literal["completed", "failed"]


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class BoundingBox(CamelModel):
    x: float
    y: float
    w: float
    h: float


class TableData(CamelModel):
    rows: int
    cols: int
    cells: list[list[str]]
    summary: str | None = None


class FigureData(CamelModel):
    kind: Literal["image", "chart", "geometry"] = "image"
    description: str | None = None


class GeometryData(CamelModel):
    shapes: list[str] = Field(default_factory=list)
    relations: list[str] = Field(default_factory=list)
    description: str | None = None


class Element(CamelModel):
    element_id: str
    type: ElementType
    reading_order: int
    text: str | None = None
    spoken_text: str | None = None
    bounding_box: BoundingBox | None = None
    confidence: float | None = None
    latex: str | None = None
    table: TableData | None = None
    figure: FigureData | None = None
    geometry: GeometryData | None = None


class Page(CamelModel):
    page_number: int
    width: float
    height: float
    status: PageState = "completed"
    error: str | None = None
    elements: list[Element] = Field(default_factory=list)


class PdfPageInfo(CamelModel):
    page_number: int
    has_text_layer: bool


class PdfAnalysis(CamelModel):
    pdf_kind: PdfKind
    page_count: int
    pages: list[PdfPageInfo]


class AnalyzeRequest(CamelModel):
    pdf_relative_path: str


class ProcessPageRequest(CamelModel):
    pdf_relative_path: str
    page_number: int = Field(ge=1)


class SummarizeRequest(CamelModel):
    elements: list[Element]


class SummarizeResponse(CamelModel):
    summary: str


class VisionDescribeRequest(CamelModel):
    """Ảnh cắt một vùng trang chụp (base64 JPEG/PNG) cần mô tả."""

    kind: Literal["figure", "chart", "formula", "table"]
    # ~2MB ảnh sau khi giải mã base64
    image_base64: str = Field(min_length=8, max_length=2_900_000)


class VisionDescribeResponse(CamelModel):
    text: str | None = None
    latex: str | None = None
    spoken_text: str | None = None


ModerationLabel = Literal["CLEAN", "PROFANITY_VENTING", "HATE_SPEECH", "SELF_HARM_CRISIS"]


class ModerationRequest(CamelModel):
    """Các đoạn văn bản (đã OCR/đọc từ PDF) cần phân loại nội dung."""

    texts: list[str] = Field(min_length=1, max_length=200)

    @field_validator("texts")
    @classmethod
    def _limit_length(cls, texts: list[str]) -> list[str]:
        if any(len(t) > 20_000 for t in texts):
            raise ValueError("Mỗi đoạn tối đa 20000 ký tự")
        return texts


class ModerationResult(CamelModel):
    label: ModerationLabel
    confidence: float
    # True khi nhãn khác CLEAN và độ tin cậy đạt ngưỡng (MODERATION_MIN_CONFIDENCE).
    flagged: bool


class ModerationResponse(CamelModel):
    results: list[ModerationResult]
