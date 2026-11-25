import { requireOptionalNativeModule } from 'expo';

/** Toạ độ chuẩn hoá 0..1 theo ảnh đầu vào. */
export type NormPoint = { x: number; y: number };

/** Kết quả dd3_detect của docdetect_v3 (C++), góc theo thứ tự TL, TR, BR, BL. */
export type DocDetectResult = {
  found: boolean;
  reason: 'found' | 'none' | 'low_contrast';
  confidence: number;
  corners: [NormPoint, NormPoint, NormPoint, NormPoint] | null;
  area: number;
  /** Phương sai Laplacian trên ảnh làm việc (cạnh dài 256 px). */
  sharpness: number;
  ms: number;
  score: number;
  method: 'lines' | 'color' | 'bright' | 'dark' | 'edges' | null;
  candidates: number;
};

export type PreprocessResult = {
  /** Ảnh trang đã nắn phẳng + dựng thẳng (bản gốc, OCR đọc bản này). */
  uri: string;
  /** Bản "Rõ chữ" (nền trắng, chữ đậm) để xem; null nếu không yêu cầu. */
  enhancedUri: string | null;
  width: number;
  height: number;
  /** True nếu đã tìm thấy trang và nắn phẳng. */
  cropped: boolean;
  confidence: number;
  /** Số độ đã xoay theo chiều kim đồng hồ để dựng thẳng trang (PP-LCNet doc_ori). */
  rotate: number;
  orientationScore: number;
  /** True nếu dùng khung Tracker thay cho kết quả detect lại lúc chụp. */
  usedHint: boolean;
};

type Box4 = [number, number, number, number];

/** Một dòng chữ Tesseract (cùng cấu trúc với kết quả TSV của doclayout/Scan). */
export type OcrLineResult = {
  block: number;
  par: number;
  line: number;
  /** bbox pixel trên ảnh vào: [x0, y0, x1, y1]. */
  box: Box4;
  words: { text: string; conf: number; box: Box4 }[];
};

/** Nhãn vùng của PP-DocLayout-M (xem assets/ocr/layout.json). */
export type LayoutLabel = string;

export type LayoutRegionResult = { label: LayoutLabel; score: number; box: [number, number, number, number] };

export type PageAnalysis = {
  width: number;
  height: number;
  /** Vùng bố cục (chưa sắp thứ tự đọc). */
  regions: LayoutRegionResult[];
  /** Dòng chữ Tesseract của cả trang, theo thứ tự đọc của Tesseract. */
  lines: OcrLineResult[];
  /** Cỡ ảnh Tesseract đã đọc (sau khi đổi cỡ). */
  ocrSize: [number, number];
  /** Lưới kẻ của từng vùng bảng (null nếu bảng không có đường kẻ). */
  tables: { regionIndex: number; grid: { rows: number[]; cols: number[] } | null }[];
  /** Ảnh cắt JPEG (base64) của hình/biểu đồ/công thức/bảng, để gửi lên server mô tả. */
  crops: { regionIndex: number; label: LayoutLabel; jpegBase64: string }[];
  layoutMs: number;
  ocrMs: number;
  ms: number;
};

type DocScanNative = {
  version(): string;
  /** Detect đồng bộ trên ảnh RGBA nhỏ (khung camera đã thu nhỏ). */
  detectRgba(pixels: Uint8Array, width: number, height: number): DocDetectResult;
  /**
   * Bước chụp của doclayout/Scan: detect lại, đối chiếu khung Tracker `hint` (8 số chuẩn hoá trên khung phân tích
   * tỉ lệ `hintAspect`), nắn phẳng (≤ 2400 px), dựng thẳng theo hướng trang, ghi JPEG ra `outputUri` và bản "Rõ chữ"
   * ra `enhancedUri`.
   */
  preprocessPhoto(
    inputUri: string,
    outputUri: string,
    enhancedUri: string | null,
    hint: number[] | null,
    hintAspect: number | null,
  ): Promise<PreprocessResult>;
  /** Bố cục (PP-DocLayout-M) + Tesseract tiếng Việt + lưới bảng + ảnh cắt cần mô tả. */
  analyzePage(uri: string): Promise<PageAnalysis>;
  /** Nạp sẵn model hướng trang, bố cục và Tesseract (tránh trễ ở lần đầu). */
  warmUp(): Promise<void>;
};

const native = requireOptionalNativeModule<DocScanNative>('DocScan');

/** False khi chạy trong bản build chưa có module native (Expo Go, web, test). */
export const isDocScanAvailable = native != null;

function requireNative(): DocScanNative {
  if (!native) {
    throw new Error('Thiếu module DocScan. Hãy build lại ứng dụng (npx expo run:android hoặc EAS build).');
  }
  return native;
}

export const DocScan = {
  version: () => requireNative().version(),
  detectRgba: (pixels: Uint8Array, width: number, height: number) => requireNative().detectRgba(pixels, width, height),
  preprocessPhoto: (
    inputUri: string,
    outputUri: string,
    options: { enhancedUri?: string | null; hint?: number[] | null; hintAspect?: number | null } = {},
  ) =>
    requireNative().preprocessPhoto(inputUri, outputUri, options.enhancedUri ?? null, options.hint ?? null, options.hintAspect ?? null),
  analyzePage: (uri: string) => requireNative().analyzePage(uri),
  warmUp: () => requireNative().warmUp(),
};
