from fastapi import FastAPI

from app.api.health import router as health_router
from app.api.moderation import router as moderation_router
from app.api.pages import router as pages_router
from app.api.pdf import router as pdf_router
from app.api.vision import router as vision_router

app = FastAPI(title="PBL6 AI Service", version="0.2.0")
app.include_router(health_router)
app.include_router(pdf_router)
app.include_router(pages_router)
app.include_router(vision_router)
app.include_router(moderation_router)
