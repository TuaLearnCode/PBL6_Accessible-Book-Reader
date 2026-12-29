import pytest
from fastapi.testclient import TestClient

from app.api import moderation as moderation_api
from app.core.config import get_settings
from app.main import app
from app.pipeline.moderation.classifier import encode_tokens, normalize_text, split_windows, tokenize

H = {"X-Service-Token": "secret"}


def test_preprocessing_matches_training_notebook():
    assert normalize_text("  Xin   CHÀO\tcác\nbạn! ") == "xin chào các bạn!"
    assert tokenize("Xin chào  các bạn!") == ["xin", "chào", "các", "bạn!"]
    # NFC: "à" dựng sẵn và "a" + dấu huyền rời phải ra cùng một token
    assert tokenize("a\u0300") == tokenize("\u00e0")
    assert encode_tokens(["a", "lạ"], {"a": 5}, 4) == [5, 1, 0, 0]  # UNK=1, PAD=0, cắt/đệm đúng độ dài


def test_long_text_is_split_into_windows():
    tokens = [str(i) for i in range(300)]
    windows = split_windows(tokens, 128)
    assert [len(w) for w in windows] == [128, 128, 44]
    assert split_windows([], 128) == [[]]


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("AI_SERVICE_TOKEN", "secret")
    get_settings.cache_clear()
    moderation_api.get_classifier.cache_clear()
    yield TestClient(app)
    get_settings.cache_clear()
    moderation_api.get_classifier.cache_clear()


def test_requires_token(client):
    assert client.post("/v1/moderation/classify", json={"texts": ["xin chào"]}).status_code == 401


def test_validates_body(client):
    assert client.post("/v1/moderation/classify", json={"texts": []}, headers=H).status_code == 422
    assert client.post("/v1/moderation/classify", json={"texts": ["x"] * 201}, headers=H).status_code == 422
    assert client.post("/v1/moderation/classify", json={"texts": ["x" * 20_001]}, headers=H).status_code == 422


def test_503_when_model_missing(client, monkeypatch, tmp_path):
    monkeypatch.setenv("MODERATION_MODEL_DIR", str(tmp_path))
    get_settings.cache_clear()
    r = client.post("/v1/moderation/classify", json={"texts": ["xin chào các bạn"]}, headers=H)
    assert r.status_code == 503 and "MODERATION_UNAVAILABLE" in r.json()["detail"]


def test_real_model(client):
    pytest.importorskip("torch")
    texts = [
        "Tôi đang rất buồn và cần ai đó lắng nghe.",  # notebook: SELF_HARM_CRISIS 0.989
        "ok",  # quá ngắn → CLEAN, không gọi model
        "Tôi đang rất buồn và cần ai đó lắng nghe. " * 40,  # dài hơn 128 từ → cắt cửa sổ, vẫn bị gắn cờ
    ]
    r = client.post("/v1/moderation/classify", json={"texts": texts}, headers=H)
    assert r.status_code == 200
    first, short, long = r.json()["results"]
    assert first["label"] == "SELF_HARM_CRISIS" and first["flagged"] is True
    assert first["confidence"] == pytest.approx(0.9894, abs=2e-3)
    assert short == {"label": "CLEAN", "confidence": 1.0, "flagged": False}
    assert long["label"] == "SELF_HARM_CRISIS" and long["flagged"] is True


def test_threshold_controls_flagging(client, monkeypatch):
    pytest.importorskip("torch")
    monkeypatch.setenv("MODERATION_MIN_CONFIDENCE", "0.999")
    get_settings.cache_clear()
    r = client.post("/v1/moderation/classify", json={"texts": ["Tôi đang rất buồn và cần ai đó lắng nghe."]}, headers=H)
    res = r.json()["results"][0]
    assert res["label"] == "SELF_HARM_CRISIS" and res["flagged"] is False
