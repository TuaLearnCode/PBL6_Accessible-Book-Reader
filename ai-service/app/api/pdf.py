from __future__ import annotations

from pathlib import Path

import pymupdf as fitz
from fastapi import APIRouter, Depends, HTTPException

from app.core.auth import verify_service_token
from app.core.config import get_settings
from app.pipeline.pdf.analyzer import analyze_pdf
from app.schemas.structured import AnalyzeRequest, PdfAnalysis

router = APIRouter(prefix="/v1/pdf", dependencies=[Depends(verify_service_token)])


def resolve_pdf(relative: str) -> Path:
    """Chỉ cho phép đọc file nằm trong STORAGE_ROOT (chống path traversal)."""
    root = get_settings().storage_root
    path = (root / relative).resolve()
    if root != path and root not in path.parents:
        raise HTTPException(400, "Đường dẫn PDF không hợp lệ")
    if not path.is_file():
        raise HTTPException(404, "Không tìm thấy file PDF")
    return path


@router.post("/analyze", response_model=PdfAnalysis, response_model_by_alias=True)
def analyze(req: AnalyzeRequest) -> PdfAnalysis:
    path = resolve_pdf(req.pdf_relative_path)
    try:
        with fitz.open(path) as doc:
            return analyze_pdf(doc)
    except Exception as exc:
        raise HTTPException(422, f"Không đọc được PDF: {exc}") from exc
