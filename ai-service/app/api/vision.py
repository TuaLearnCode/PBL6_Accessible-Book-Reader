"""Mô tả ảnh vùng cắt (hình, biểu đồ, công thức, bảng) cho camera-mode trên điện thoại.

Chỉ Spring Boot gọi (X-Service-Token). Ảnh không được lưu lại.
"""
from __future__ import annotations

import base64
import binascii
import logging

from fastapi import APIRouter, Depends, HTTPException

from app.core.auth import verify_service_token
from app.core.llm import llm_available
from app.pipeline.vision.region_describer import describe_region
from app.schemas.structured import VisionDescribeRequest, VisionDescribeResponse

log = logging.getLogger(__name__)
router = APIRouter(prefix="/v1/vision", dependencies=[Depends(verify_service_token)])

MAX_IMAGE_BYTES = 2 * 1024 * 1024


def _mime_of(data: bytes) -> str | None:
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    return None


@router.post("/describe", response_model=VisionDescribeResponse, response_model_by_alias=True)
def describe(req: VisionDescribeRequest) -> VisionDescribeResponse:
    try:
        image = base64.b64decode(req.image_base64, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise HTTPException(422, "Ảnh base64 không hợp lệ") from exc
    if len(image) > MAX_IMAGE_BYTES:
        raise HTTPException(413, "Ảnh vượt quá 2MB")
    mime = _mime_of(image)
    if mime is None:
        raise HTTPException(422, "Chỉ nhận ảnh JPEG hoặc PNG")
    if not llm_available():
        raise HTTPException(503, "LLM_UNAVAILABLE: chưa cấu hình OPENAI_API_KEY cho ai-service")
    result = describe_region(req.kind, image, mime)
    log.info("Mô tả vùng %s (%d byte): %s", req.kind, len(image), "ok" if result else "thất bại")
    if result is None:
        raise HTTPException(502, "Dịch vụ OpenAI không mô tả được ảnh này")
    return VisionDescribeResponse(text=result.text, latex=result.latex, spoken_text=result.spoken_text)
