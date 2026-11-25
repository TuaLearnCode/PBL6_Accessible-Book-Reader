from __future__ import annotations

import pymupdf as fitz
from fastapi import APIRouter, Depends, HTTPException

from app.api.pdf import resolve_pdf
from app.core.auth import verify_service_token
from app.core.config import get_settings
from app.pipeline.engines import get_engines
from app.pipeline.orchestrator import process_pdf_page
from app.pipeline.summarizer import summarize_elements
from app.schemas.structured import Page, ProcessPageRequest, SummarizeRequest, SummarizeResponse

router = APIRouter(prefix="/v1/pages", dependencies=[Depends(verify_service_token)])


@router.post("/process", response_model=Page, response_model_by_alias=True)
def process_pdf(req: ProcessPageRequest) -> Page:
    path = resolve_pdf(req.pdf_relative_path)
    with fitz.open(path) as doc:
        if req.page_number > doc.page_count:
            raise HTTPException(400, "Số trang vượt quá số trang của PDF")
        return process_pdf_page(doc, req.page_number, get_engines(), get_settings().render_dpi)


@router.post("/summarize", response_model=SummarizeResponse, response_model_by_alias=True)
def summarize(req: SummarizeRequest) -> SummarizeResponse:
    return SummarizeResponse(summary=summarize_elements(req.elements))
