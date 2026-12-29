from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

try:  # nạp ai-service/.env (đã gitignore) nếu có; biến môi trường thật luôn được ưu tiên
    from dotenv import load_dotenv

    load_dotenv(Path(__file__).resolve().parents[2] / ".env", override=False)
except ImportError:
    pass


@dataclass(frozen=True)
class Settings:
    service_token: str
    storage_root: Path
    openai_api_key: str
    llm_model: str
    render_dpi: int
    llm_timeout_s: float
    moderation_model_dir: Path
    moderation_min_confidence: float
    moderation_min_tokens: int


@lru_cache
def get_settings() -> Settings:
    return Settings(
        service_token=os.getenv("AI_SERVICE_TOKEN", ""),
        storage_root=Path(os.getenv("STORAGE_ROOT", "../data")).resolve(),
        openai_api_key=os.getenv("OPENAI_API_KEY", ""),
        llm_model=os.getenv("LLM_MODEL", "gpt-4.1-mini"),
        render_dpi=int(os.getenv("RENDER_DPI", "200")),
        llm_timeout_s=float(os.getenv("LLM_TIMEOUT_S", "30")),
        moderation_model_dir=Path(
            os.getenv("MODERATION_MODEL_DIR", str(Path(__file__).resolve().parents[2] / "model_safe_content"))
        ).resolve(),
        moderation_min_confidence=float(os.getenv("MODERATION_MIN_CONFIDENCE", "0.8")),
        moderation_min_tokens=int(os.getenv("MODERATION_MIN_TOKENS", "3")),
    )
