"""Phân loại nội dung văn bản bằng TextCNN (huấn luyện từ đầu, xem model_safe_content/safe-content.ipynb).

4 lớp: CLEAN, PROFANITY_VENTING, HATE_SPEECH, SELF_HARM_CRISIS. Tiền xử lý PHẢI giống lúc huấn luyện
(Unicode NFC + chữ thường + gộp khoảng trắng + tách theo khoảng trắng); đổi cách này thì phải train lại.

`torch` được import lười: ai-service vẫn chạy (các endpoint khác) khi chưa cài torch, chỉ endpoint này báo 503.
"""
from __future__ import annotations

import json
import re
import threading
import unicodedata
from dataclasses import dataclass
from pathlib import Path

PAD_IDX, UNK_IDX = 0, 1
CLEAN = "CLEAN"


def normalize_text(text: str) -> str:
    text = unicodedata.normalize("NFC", str(text)).lower().strip()
    return re.sub(r"\s+", " ", text)


def tokenize(text: str) -> list[str]:
    return normalize_text(text).split()


def encode_tokens(tokens: list[str], vocab: dict[str, int], max_length: int) -> list[int]:
    ids = [vocab.get(t, UNK_IDX) for t in tokens][:max_length]
    return ids + [PAD_IDX] * (max_length - len(ids))


def split_windows(tokens: list[str], max_length: int) -> list[list[str]]:
    """Cắt văn bản dài thành các cửa sổ ≤ max_length từ (model chỉ nhìn 128 từ đầu của mỗi mẫu)."""
    return [tokens[i:i + max_length] for i in range(0, len(tokens), max_length)] or [[]]


@dataclass(frozen=True)
class Verdict:
    label: str
    confidence: float
    flagged: bool
    probabilities: dict[str, float]


class ModerationUnavailable(RuntimeError):
    """Chưa cài torch hoặc thiếu file model."""


class TextClassifier:
    def __init__(self, model_dir: Path, min_confidence: float, min_tokens: int) -> None:
        try:
            import torch
            import torch.nn as nn
            import torch.nn.functional as F
        except ImportError as exc:  # pragma: no cover - phụ thuộc môi trường
            raise ModerationUnavailable("Chưa cài torch (pip install -r requirements-moderation.txt)") from exc

        for name in ("best_textcnn.pt", "vocab.json", "config.json"):
            if not (model_dir / name).is_file():
                raise ModerationUnavailable(f"Thiếu {model_dir / name}")

        class TextCNN(nn.Module):  # giữ nguyên kiến trúc của notebook để nạp được state_dict
            def __init__(self, vocab_size, embedding_dim, num_filters, kernel_sizes, num_classes, dropout, pad_idx=0):
                super().__init__()
                self.pad_idx = pad_idx
                self.embedding = nn.Embedding(vocab_size, embedding_dim, padding_idx=pad_idx)
                self.convs = nn.ModuleList([nn.Conv1d(embedding_dim, num_filters, kernel_size=k) for k in kernel_sizes])
                self.dropout = nn.Dropout(dropout)
                self.fc = nn.Linear(num_filters * len(kernel_sizes), num_classes)

            def forward(self, x):
                lengths = x.ne(self.pad_idx).sum(dim=1)
                x = self.embedding(x).transpose(1, 2)
                pooled = []
                for conv in self.convs:
                    h = F.relu(conv(x))
                    valid = (lengths - conv.kernel_size[0] + 1).clamp(min=1)
                    mask = torch.arange(h.size(-1), device=h.device)[None, :] < valid[:, None]
                    pooled.append(h.masked_fill(~mask[:, None, :], float("-inf")).amax(dim=-1))
                return self.fc(self.dropout(torch.cat(pooled, dim=1)))

        self._torch = torch
        self.vocab: dict[str, int] = json.loads((model_dir / "vocab.json").read_text(encoding="utf-8"))
        cfg = json.loads((model_dir / "config.json").read_text(encoding="utf-8"))
        self.labels: dict[int, str] = {int(k): v for k, v in cfg["label_names"].items()}
        self.max_length: int = int(cfg["training"]["max_length"])
        # weights_only=True: checkpoint chỉ gồm tensor + số, không cần chạy pickle tuỳ ý.
        ckpt = torch.load(model_dir / "best_textcnn.pt", map_location="cpu", weights_only=True)
        self.net = TextCNN(**ckpt["model_kwargs"])
        self.net.load_state_dict(ckpt["model_state_dict"])
        self.net.eval()
        self.min_confidence = min_confidence
        self.min_tokens = min_tokens
        self._lock = threading.Lock()

    def _probabilities(self, windows: list[list[str]]) -> list[list[float]]:
        torch = self._torch
        x = torch.tensor([encode_tokens(w, self.vocab, self.max_length) for w in windows], dtype=torch.long)
        with self._lock, torch.no_grad():
            return torch.softmax(self.net(x), dim=1).tolist()

    def _verdict(self, probs: list[float]) -> Verdict:
        idx = max(range(len(probs)), key=probs.__getitem__)
        label = self.labels[idx]
        return Verdict(label, probs[idx], label != CLEAN and probs[idx] >= self.min_confidence,
                       {self.labels[i]: p for i, p in enumerate(probs)})

    def classify(self, texts: list[str]) -> list[Verdict]:
        """Mỗi văn bản → một kết luận. Văn bản dài được cắt cửa sổ; chỉ cần một cửa sổ vi phạm là bị gắn cờ."""
        token_lists = [tokenize(t) for t in texts]
        windows: list[list[str]] = []
        owner: list[int] = []
        for i, tokens in enumerate(token_lists):
            if len(tokens) < self.min_tokens:  # quá ngắn (số trang, tiêu đề…): model không đủ ngữ cảnh
                continue
            for w in split_windows(tokens, self.max_length):
                windows.append(w)
                owner.append(i)
        verdicts: list[Verdict | None] = [None] * len(texts)
        if windows:
            for i, probs in zip(owner, self._probabilities(windows)):
                v = self._verdict(probs)
                cur = verdicts[i]
                # Ưu tiên cửa sổ bị gắn cờ có độ tin cậy cao nhất; nếu không có thì giữ cửa sổ "ít sạch" nhất.
                if cur is None or (v.flagged, v.flagged and v.confidence, -v.probabilities[CLEAN]) > (
                    cur.flagged, cur.flagged and cur.confidence, -cur.probabilities[CLEAN]):
                    verdicts[i] = v
        clean_probs = {label: (1.0 if label == CLEAN else 0.0) for label in self.labels.values()}
        return [v or Verdict(CLEAN, 1.0, False, clean_probs) for v in verdicts]
