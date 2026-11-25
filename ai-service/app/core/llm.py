"""Gọi OpenAI API (Chat Completions). Mọi lỗi/từ chối đều trả None để pipeline tự fallback."""
from __future__ import annotations

import base64
import logging
from functools import lru_cache

from app.core.config import get_settings

log = logging.getLogger(__name__)

DEFAULT_MAX_TOKENS = 1000


def llm_available() -> bool:
    return bool(get_settings().openai_api_key)


@lru_cache
def _client():
    from openai import OpenAI  # import lười: ai-service vẫn chạy khi chưa cài SDK

    s = get_settings()
    return OpenAI(api_key=s.openai_api_key, timeout=s.llm_timeout_s)


def image_block(image: bytes, mime: str = "image/png") -> dict:
    data = base64.b64encode(image).decode("ascii")
    return {"type": "image_url", "image_url": {"url": f"data:{mime};base64,{data}"}}


def text_block(text: str) -> dict:
    return {"type": "text", "text": text}


def ask_llm(content: list[dict] | str, system: str, max_tokens: int = DEFAULT_MAX_TOKENS) -> str | None:
    if not llm_available():
        return None
    try:
        resp = _client().chat.completions.create(
            model=get_settings().llm_model,
            max_completion_tokens=max_tokens,
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": content},
            ],
        )
    except Exception as exc:  # APIError, timeout, thiếu SDK... -> fallback
        log.warning("OpenAI API lỗi: %s", exc)
        return None
    choice = resp.choices[0] if resp.choices else None
    if choice is None:
        return None
    if getattr(choice.message, "refusal", None) or choice.finish_reason == "content_filter":
        log.warning("OpenAI từ chối hoặc lọc nội dung (finish_reason=%s)", choice.finish_reason)
        return None
    return (choice.message.content or "").strip() or None
