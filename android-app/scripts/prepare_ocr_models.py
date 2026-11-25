"""Chuẩn bị model chạy trên điện thoại cho camera-mode (dây chuyền của doclayout/Scan).

Kết quả ghi vào modules/docscan/android/src/main/assets/ocr/:
  layout.onnx              - bố cục PP-DocLayout-M (~23MB, ảnh vào 640x640, 23 loại vùng; đã gồm NMS,
                             ra [N, 6] = lớp, điểm, x1, y1, x2, y2), chuyển từ model Paddle chính thức
  layout.json              - tiền xử lý (kích thước, mean/std), danh sách nhãn, ngưỡng điểm
  doc_ori.onnx             - hướng trang PP-LCNet_x1_0_doc_ori (bản ONNX chính thức của PaddlePaddle,
                             cùng file với doclayout/Scan)
  tessdata/vie.traineddata - Tesseract tiếng Việt (tessdata_fast, Apache-2.0), cùng file với doclayout/Scan

Bản bố cục nhẹ hơn (~5MB, kém chính xác hơn): --layout PP-DocLayout-S.
Nhận dạng chữ dùng Tesseract (thư viện Tesseract4Android trong build.gradle), không cần chuyển model.

Yêu cầu: Python 3.11 trong một venv riêng (đường dẫn ngắn trên Windows), đã kiểm chứng với:
    pip install paddlepaddle==3.1.0 paddle2onnx==2.1.0 pyyaml packaging
(paddle2onnx 2.1.0 lỗi "DLL load failed" với paddlepaddle 3.2/3.3 trên Windows.)
Chạy từ thư mục android-app:  python scripts/prepare_ocr_models.py
"""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
import tarfile
import tempfile
import urllib.request
from pathlib import Path

import yaml

BASE_URL = "https://paddle-model-ecology.bj.bcebos.com/paddlex/official_inference_model/paddle3.0.0"
MODELS = {"layout": "PP-DocLayout-M"}
# Cùng nguồn và cùng phiên bản với doclayout/Scan (Core/tools/export_layout_extra.py, README).
DOC_ORI_URL = (
    "https://huggingface.co/PaddlePaddle/PP-LCNet_x1_0_doc_ori_onnx/resolve/"
    "7330ab7039123e46af2dc03154b9969aa412c61d/inference.onnx"
)
VIE_TRAINEDDATA_URL = "https://github.com/tesseract-ocr/tessdata_fast/raw/main/vie.traineddata"
OUT_DIR = Path(__file__).resolve().parents[1] / "modules" / "docscan" / "android" / "src" / "main" / "assets" / "ocr"


def download(name: str, work: Path) -> Path:
    tar_path = work / f"{name}_infer.tar"
    if not tar_path.exists():
        url = f"{BASE_URL}/{name}_infer.tar"
        print(f"Tải {url}")
        with urllib.request.urlopen(url, timeout=120) as resp, open(tar_path, "wb") as f:
            shutil.copyfileobj(resp, f)
    with tarfile.open(tar_path) as tar:
        tar.extractall(work, filter="data")
    model_dir = work / f"{name}_infer"
    if not model_dir.is_dir():
        raise SystemExit(f"Không thấy thư mục {model_dir} sau khi giải nén")
    return model_dir


def convert(model_dir: Path, target: Path, opset: int = 14) -> None:
    model_file = "inference.json" if (model_dir / "inference.json").exists() else "inference.pdmodel"
    cmd = [
        sys.executable, "-m", "paddle2onnx.command",
        "--model_dir", str(model_dir),
        "--model_filename", model_file,
        "--params_filename", "inference.pdiparams",
        "--save_file", str(target),
        "--opset_version", str(opset),
        "--enable_onnx_checker", "True",
    ]
    print("Chuyển ONNX:", target.name)
    try:
        subprocess.run(cmd, check=True)
    except subprocess.CalledProcessError:
        # Một số bản paddle2onnx chỉ có lệnh `paddle2onnx` trên PATH.
        subprocess.run(["paddle2onnx", *cmd[3:]], check=True)


def fetch(url: str, target: Path) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    print(f"Tải {url}")
    with urllib.request.urlopen(url, timeout=120) as resp, open(target, "wb") as f:
        shutil.copyfileobj(resp, f)


def export_layout_config(model_dir: Path, target: Path) -> int:
    """Ghi tiền xử lý + nhãn của model bố cục cho LayoutDetector.kt."""
    config = yaml.safe_load((model_dir / "inference.yml").read_text(encoding="utf-8"))
    pre = {op["type"]: op for op in config["Preprocess"]}
    resize, norm = pre["Resize"], pre["NormalizeImage"]
    if resize.get("keep_ratio"):
        raise SystemExit("LayoutDetector.kt chỉ hỗ trợ Resize keep_ratio=false")
    layout = {
        "model": config["Global"]["model_name"],
        # PaddleX đọc ảnh cho model phát hiện ở dạng RGB (khác PaddleOCR dùng BGR).
        "colorOrder": "RGB",
        "targetSize": resize["target_size"],  # [cao, rộng]
        "scale": 1 / 255 if norm.get("is_scale", True) else 1.0,
        "mean": norm["mean"],
        "std": norm["std"],
        "threshold": float(config.get("draw_threshold", 0.5)),
        "labels": config["label_list"],
    }
    target.write_text(json.dumps(layout, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return len(layout["labels"])


def main() -> None:
    # Console Windows mặc định cp1252 không in được tiếng Việt.
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--work", type=Path, default=None, help="thư mục tạm để tải/giải nén (mặc định: thư mục tạm)")
    parser.add_argument("--layout", default=MODELS["layout"], help=f"model bố cục (mặc định {MODELS['layout']})")
    parser.add_argument("--out", type=Path, default=OUT_DIR, help="thư mục ghi model và cấu hình")
    args = parser.parse_args()
    work = args.work or Path(tempfile.mkdtemp(prefix="ppocr-"))
    work.mkdir(parents=True, exist_ok=True)
    out = args.out
    out.mkdir(parents=True, exist_ok=True)

    layout_dir = download(args.layout, work)
    convert(layout_dir, out / "layout.onnx", opset=16)
    labels = export_layout_config(layout_dir, out / "layout.json")
    fetch(DOC_ORI_URL, out / "doc_ori.onnx")
    fetch(VIE_TRAINEDDATA_URL, out / "tessdata" / "vie.traineddata")
    print(f"Xong: {out} (bố cục {args.layout}, {labels} nhãn; hướng trang; Tesseract vie)")


if __name__ == "__main__":
    main()
