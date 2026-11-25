import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import app


@pytest.fixture
def client(tmp_path, monkeypatch, text_pdf):
    monkeypatch.setenv("STORAGE_ROOT", str(text_pdf.parent))
    monkeypatch.setenv("AI_SERVICE_TOKEN", "secret")
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    get_settings.cache_clear()
    yield TestClient(app)
    get_settings.cache_clear()


H = {"X-Service-Token": "secret"}


def test_requires_token(client):
    assert client.post("/v1/pdf/analyze", json={"pdfRelativePath": "text.pdf"}).status_code == 401


def test_analyze_and_process(client):
    r = client.post("/v1/pdf/analyze", json={"pdfRelativePath": "text.pdf"}, headers=H)
    assert r.status_code == 200
    assert r.json() == {
        "pdfKind": "text_layer",
        "pageCount": 2,
        "pages": [{"pageNumber": 1, "hasTextLayer": True}, {"pageNumber": 2, "hasTextLayer": True}],
    }
    r = client.post("/v1/pages/process", json={"pdfRelativePath": "text.pdf", "pageNumber": 1}, headers=H)
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "completed" and body["elements"][0]["readingOrder"] == 0


def test_path_traversal_rejected(client):
    r = client.post("/v1/pdf/analyze", json={"pdfRelativePath": "../../etc/passwd"}, headers=H)
    assert r.status_code == 400


def test_page_out_of_range(client):
    r = client.post("/v1/pages/process", json={"pdfRelativePath": "text.pdf", "pageNumber": 9}, headers=H)
    assert r.status_code == 400


def test_summarize_fallback(client):
    els = [{"elementId": "a", "type": "paragraph", "readingOrder": 0, "text": "Câu một. Câu hai. Câu ba. Câu bốn."}]
    r = client.post("/v1/pages/summarize", json={"elements": els}, headers=H)
    assert r.status_code == 200 and r.json()["summary"].startswith("Câu một.")


def test_camera_image_endpoint_removed(client):
    """Camera-mode chạy trên điện thoại: AI service không còn nhận ảnh chụp."""
    r = client.post("/v1/pages/process-image", files={"file": ("x.png", b"x", "image/png")}, headers=H)
    assert r.status_code == 404
