from __future__ import annotations

import hmac
import logging

from fastapi import Header, HTTPException, status

from app.core.config import get_settings

log = logging.getLogger(__name__)


def verify_service_token(x_service_token: str | None = Header(default=None)) -> None:
    """Service-to-service auth: Spring Boot gửi header X-Service-Token."""
    expected = get_settings().service_token
    if not expected:
        log.warning("AI_SERVICE_TOKEN chưa cấu hình - bỏ qua kiểm tra token (chỉ dùng khi dev).")
        return
    if not x_service_token or not hmac.compare_digest(x_service_token, expected):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Service token không hợp lệ")
