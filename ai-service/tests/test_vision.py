import base64

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import app
from app.pipeline.vision import region_describer

H = {"X-Service-Token": "secret"}


def _jpeg_b64() -> str:
    ok, buf = cv2.imencode(".jpg", np.full((40, 60, 3), 200, np.uint8))
    assert ok
    return base64.b64encode(buf.tobytes()).decode("ascii")


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("AI_SERVICE_TOKEN", "secret")
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test")
    get_settings.cache_clear()
    yield TestClient(app)
    get_settings.cache_clear()


@pytest.fixture
def fake_llm(monkeypatch):
    calls = []

    def ask(content, system, max_tokens=1000):
        calls.append((content, system))
        prompt = content[-1]["text"] if isinstance(content, list) else content
        if "LaTeX" in prompt:
            return "```latex\n$x^2 + 1$\n```"
        if prompt.startswith("Công thức:"):
            return "x bình phương cộng một"
        return "Biểu đồ cột tăng dần."

    monkeypatch.setattr(region_describer, "ask_llm", ask)
    monkeypatch.setattr("app.pipeline.formula.llm_reader.ask_llm", ask)
    return calls


def test_requires_service_token(client):
    r = client.post("/v1/vision/describe", json={"kind": "chart", "imageBase64": _jpeg_b64()})
    assert r.status_code == 401


@pytest.mark.parametrize("kind", ["figure", "chart", "table"])
def test_describes_figure_chart_table(client, fake_llm, kind):
    r = client.post("/v1/vision/describe", json={"kind": kind, "imageBase64": _jpeg_b64()}, headers=H)
    assert r.status_code == 200
    assert r.json() == {"text": "Biểu đồ cột tăng dần.", "latex": None, "spokenText": "Biểu đồ cột tăng dần."}
    image_part = fake_llm[0][0][0]
    assert image_part["image_url"]["url"].startswith("data:image/jpeg;base64,")


def test_formula_returns_latex_and_spoken_text(client, fake_llm):
    r = client.post("/v1/vision/describe", json={"kind": "formula", "imageBase64": _jpeg_b64()}, headers=H)
    assert r.status_code == 200
    body = r.json()
    assert body["latex"] == "x^2 + 1"
    # Biểu thức ngắn (≤ 12 ký tự) được đọc bằng Math Parser nội bộ, không tốn thêm lời gọi API.
    assert body["spokenText"] == "x bình phương cộng 1"


def test_without_api_key_returns_503(client, monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "")
    get_settings.cache_clear()
    r = client.post("/v1/vision/describe", json={"kind": "figure", "imageBase64": _jpeg_b64()}, headers=H)
    assert r.status_code == 503


def test_rejects_non_image_and_bad_kind(client):
    junk = base64.b64encode(b"not an image at all").decode()
    assert client.post("/v1/vision/describe", json={"kind": "figure", "imageBase64": junk}, headers=H).status_code == 422
    r = client.post("/v1/vision/describe", json={"kind": "video", "imageBase64": _jpeg_b64()}, headers=H)
    assert r.status_code == 422


def test_rejects_too_large_image(client):
    big = base64.b64encode(b"\xff\xd8\xff" + b"0" * (2 * 1024 * 1024 + 10)).decode()
    r = client.post("/v1/vision/describe", json={"kind": "figure", "imageBase64": big}, headers=H)
    assert r.status_code in (413, 422)


def test_llm_failure_returns_502(client, monkeypatch):
    monkeypatch.setattr(region_describer, "ask_llm", lambda *a, **k: None)
    r = client.post("/v1/vision/describe", json={"kind": "chart", "imageBase64": _jpeg_b64()}, headers=H)
    assert r.status_code == 502
