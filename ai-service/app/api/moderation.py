"""Kiểm tra nội dung văn bản sau OCR/đọc PDF: an toàn hay thuộc loại nào.

Chỉ Spring Boot gọi (X-Service-Token). Văn bản không được lưu lại và không ghi vào log.
"""
from __future__ import annotations

import logging
from functools import lru_cache

from fastapi import APIRouter, Depends, HTTPException

from app.core.auth import verify_service_token
from app.core.config import get_settings
from app.pipeline.moderation.classifier import ModerationUnavailable, TextClassifier
from app.schemas.structured import ModerationRequest, ModerationResponse, ModerationResult

log = logging.getLogger(__name__)
router = APIRouter(prefix="/v1/moderation", dependencies=[Depends(verify_service_token)])


@lru_cache
def get_classifier() -> TextClassifier:
    s = get_settings()
    return TextClassifier(s.moderation_model_dir, s.moderation_min_confidence, s.moderation_min_tokens)


@router.post("/classify", response_model=ModerationResponse, response_model_by_alias=True)
def classify(req: ModerationRequest) -> ModerationResponse:
    try:
        classifier = get_classifier()
    except ModerationUnavailable as exc:
        raise HTTPException(503, f"MODERATION_UNAVAILABLE: {exc}") from exc
    verdicts = classifier.classify(req.texts)
    log.info("Kiểm tra nội dung %d đoạn, %d đoạn bị gắn cờ", len(verdicts), sum(v.flagged for v in verdicts))
    return ModerationResponse(results=[
        ModerationResult(label=v.label, confidence=round(v.confidence, 4), flagged=v.flagged) for v in verdicts
    ])
