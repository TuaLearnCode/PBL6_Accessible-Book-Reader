import {
  BorderTypes,
  ContourApproximationModes,
  DataTypes,
  InterpolationFlags,
  Mat,
  MatVector,
  MorphShapes,
  MorphTypes,
  OpenCV,
  Point,
  RetrievalModes,
  Size,
  ThresholdTypes,
} from 'react-native-fast-opencv';
import {
  detectFromPrepared,
  gradientPercentile,
  orderClockwise,
  polygonArea,
  type DetectMethod,
  type DetectResult,
  type Prepared,
  type Pt,
  type Segment,
} from './docdetect/core';
import { DEFAULT_PARAMS, type DocParams } from './docdetect/params';
import { boxCorners } from './geometry';
import { grayMatFromBytes } from './matInput';
import type { FrameMetrics, Quad } from './types';

/** Bước đang chạy, gắn vào thông báo lỗi để biết hàm OpenCV nào hỏng. */
let stage = 'init';
function step(name: string): void {
  stage = name;
}

/** Dung sai xấp xỉ đoạn thẳng từ đường viền Canny (px trên ảnh làm việc). */
const SEGMENT_EPSILON = 1.5;
/** Bỏ đường viền quá ngắn (nhiễu) để không tốn lời gọi native. */
const MIN_CONTOUR_POINTS = 4;
/** Canny: ngưỡng cao = 4.8 x phân vị 97 độ lớn gradient (Sobel/8), ngưỡng thấp = 0.4 x ngưỡng cao. */
const CANNY_HIGH_FACTOR = 4.8;
const CANNY_MIN_HIGH = 30;
const CANNY_LOW_RATIO = 0.4;

function readInt32(mat: Mat): Int32Array {
  return mat.toBuffer('int32').buffer;
}

/**
 * 4 góc (pixel) từ một đường viền như native `quad_from_contour`: bao lồi + dung sai tăng dần,
 * không ra đúng 4 đỉnh thì dùng hình chữ nhật xoay nhỏ nhất.
 */
function cornersFromContour(contour: Mat): Pt[] {
  const hull = Mat.create(1, 1, DataTypes.CV_32S);
  try {
    step('convexHull');
    OpenCV.convexHull(contour, hull);
    step('arcLength');
    const perimeter = OpenCV.arcLength(hull, true).value;
    for (const epsilon of [0.02, 0.03, 0.05, 0.08]) {
      const approx = Mat.create(1, 1, DataTypes.CV_32S);
      try {
        step('approxPolyDP(hull)');
        OpenCV.approxPolyDP(hull, approx, epsilon * perimeter, true);
        const buf = readInt32(approx);
        if (buf.length === 8) {
          return [0, 2, 4, 6].map((k) => ({ x: buf[k], y: buf[k + 1] }));
        }
      } finally {
        approx.release();
      }
    }
    step('minAreaRect');
    const rect = OpenCV.minAreaRect(hull);
    try {
      return boxCorners(rect.x, rect.y, rect.width, rect.height, rect.angle);
    } finally {
      rect.release();
    }
  } finally {
    hull.release();
  }
}

/** Ứng viên từ các vùng ngoài cùng của ảnh nhị phân `mask` (native `from_mask`). */
function regionsFromMask(
  mask: Mat,
  source: DetectMethod,
  top: number,
  P: DocParams,
  out: Prepared['regions'],
): void {
  const w = mask.cols;
  const h = mask.rows;
  const k = Math.max(3, Math.round(0.02 * Math.max(w, h)) | 1);
  const kSize = Size.create(k, k);
  const kernel = OpenCV.getStructuringElement(MorphShapes.MORPH_ELLIPSE, kSize);
  const closed = Mat.create(h, w, DataTypes.CV_8U);
  const opened = Mat.create(h, w, DataTypes.CV_8U);
  const contours = MatVector.create();
  try {
    step('morphologyEx(region)');
    OpenCV.morphologyEx(mask, closed, MorphTypes.MORPH_CLOSE, kernel);
    OpenCV.morphologyEx(closed, opened, MorphTypes.MORPH_OPEN, kernel);
    step('findContours(region)');
    OpenCV.findContours(opened, contours, RetrievalModes.RETR_EXTERNAL, ContourApproximationModes.CHAIN_APPROX_SIMPLE);
    const areas: { area: number; index: number }[] = [];
    for (let i = 0; i < contours.length; i += 1) {
      const c = contours.get(i);
      try {
        areas.push({ area: OpenCV.contourArea(c).value, index: i });
      } finally {
        c.release();
      }
    }
    areas.sort((a, b) => b.area - a.area);
    const minArea = P.minAreaRatio * w * h;
    for (const { area, index } of areas.slice(0, top)) {
      if (area < minArea) break;
      const c = contours.get(index);
      try {
        const quad = orderClockwise(cornersFromContour(c));
        if (polygonArea(quad) >= minArea) out.push({ quad, source });
      } finally {
        c.release();
      }
    }
  } finally {
    kSize.release();
    kernel.release();
    closed.release();
    opened.release();
    contours.release();
  }
}

function median(values: number[]): number {
  const v = [...values].sort((a, b) => a - b);
  return v[v.length >> 1];
}

/** Ứng viên từ phân vùng khoảng cách tới nền, sáng và tối (native `from_regions`, ảnh xám). */
function collectRegions(work: Mat, bytes: Uint8Array, P: DocParams): Prepared['regions'] {
  const w = work.cols;
  const h = work.rows;
  const out: Prepared['regions'] = [];

  // Độ sáng nền = trung vị dải viền ảnh (giả định viền chủ yếu là nền).
  const b = Math.max(2, Math.round(0.05 * Math.min(w, h)));
  const band: number[] = [];
  for (let y = 0; y < h; y += 1) {
    const bandRow = y < b || y >= h - b;
    for (let x = 0; x < w; x += 1) {
      if (!bandRow && x >= b && x < w - b) {
        x = w - b - 1;
        continue;
      }
      band.push(bytes[y * w + x]);
    }
  }
  const bg = median(band);
  const dist = new Float32Array(w * h);
  let dmax = 1;
  for (let i = 0; i < dist.length; i += 1) {
    dist[i] = Math.abs(bytes[i] - bg);
    if (dist[i] > dmax) dmax = dist[i];
  }
  const d8 = new Uint8Array(w * h);
  for (let i = 0; i < d8.length; i += 1) d8[i] = Math.min(255, Math.round(dist[i] * (255 / dmax)));

  const distMat = grayMatFromBytes(d8, w, h);
  const colorMask = Mat.create(h, w, DataTypes.CV_8U);
  const brightMask = Mat.create(h, w, DataTypes.CV_8U);
  const darkMask = Mat.create(h, w, DataTypes.CV_8U);
  try {
    step('threshold(region)');
    const otsu = ThresholdTypes.THRESH_OTSU;
    OpenCV.threshold(distMat, colorMask, 0, 255, ThresholdTypes.THRESH_BINARY | otsu);
    OpenCV.threshold(work, brightMask, 0, 255, ThresholdTypes.THRESH_BINARY | otsu);
    OpenCV.threshold(work, darkMask, 0, 255, ThresholdTypes.THRESH_BINARY_INV | otsu);
    regionsFromMask(colorMask, 'color', 2, P, out);
    regionsFromMask(brightMask, 'bright', 1, P, out);
    regionsFromMask(darkMask, 'dark', 1, P, out);
  } finally {
    distMat.release();
    colorMask.release();
    brightMask.release();
    darkMask.release();
  }
  return out;
}

/** Đoạn thẳng từ đường viền Canny (thay cho LSD của native). */
function collectSegments(edges: Mat): Segment[] {
  const segments: Segment[] = [];
  const contours = MatVector.create();
  try {
    step('findContours(edges)');
    OpenCV.findContours(edges, contours, RetrievalModes.RETR_LIST, ContourApproximationModes.CHAIN_APPROX_SIMPLE);
    for (let i = 0; i < contours.length; i += 1) {
      const contour = contours.get(i);
      const approx = Mat.create(1, 1, DataTypes.CV_32S);
      try {
        if (contour.rows < MIN_CONTOUR_POINTS) continue;
        step('approxPolyDP(edges)');
        OpenCV.approxPolyDP(contour, approx, SEGMENT_EPSILON, true);
        const buf = readInt32(approx);
        const n = buf.length / 2;
        if (n < 2) continue;
        const count = n > 2 ? n : 1;
        for (let k = 0; k < count; k += 1) {
          const next = (k + 1) % n;
          segments.push([buf[2 * k], buf[2 * k + 1], buf[2 * next], buf[2 * next + 1]]);
        }
      } finally {
        approx.release();
        contour.release();
      }
    }
  } finally {
    contours.release();
  }
  return segments;
}

/**
 * Tìm trang bằng thuật toán docdetect (port từ native/docdetect): đoạn thẳng -> đường dài -> tứ giác
 * -> chấm điểm độ phủ biên x tương phản. Đầu vào là ảnh xám 1 kênh; trả null nếu ảnh phẳng.
 */
export function detectPage(gray: Mat, P: DocParams = DEFAULT_PARAMS): DetectResult | null {
  const scale = Math.min(1, P.workSide / Math.max(gray.cols, gray.rows));
  const resized = scale < 1;
  const w = resized ? Math.round(gray.cols * scale) : gray.cols;
  const h = resized ? Math.round(gray.rows * scale) : gray.rows;

  const work = resized ? Mat.create(h, w, DataTypes.CV_8U) : gray;
  const smooth = Mat.create(h, w, DataTypes.CV_8U);
  const blurred = Mat.create(h, w, DataTypes.CV_8U);
  const lumMat = Mat.create(h, w, DataTypes.CV_8U);
  const gxMat = Mat.create(h, w, DataTypes.CV_32F);
  const gyMat = Mat.create(h, w, DataTypes.CV_32F);
  const edges = Mat.create(h, w, DataTypes.CV_8U);
  const resizeSize = Size.create(w, h);
  const kSize = Size.create(P.closeKernel, P.closeKernel);
  const blurSize = Size.create(5, 5);
  const kernel = OpenCV.getStructuringElement(MorphShapes.MORPH_ELLIPSE, kSize);
  const anchor = Point.create(-1, -1);
  try {
    if (resized) {
      step('resize');
      OpenCV.resize(gray, work, resizeSize, 0, 0, InterpolationFlags.INTER_AREA);
    }
    step('toBuffer(work)');
    const bytes = work.toBuffer('uint8').buffer;

    // Ảnh phẳng (không có gì để tìm): dừng sớm như native.
    let sum = 0;
    for (let i = 0; i < bytes.length; i += 1) sum += bytes[i];
    const mean = sum / bytes.length;
    let sq = 0;
    for (let i = 0; i < bytes.length; i += 1) sq += (bytes[i] - mean) * (bytes[i] - mean);
    if (Math.sqrt(sq / bytes.length) < P.lowContrastStd) return null;

    // Đóng hình thái để xoá chữ trong trang, giữ mép giấy.
    step('morphologyEx(close)');
    OpenCV.morphologyEx(work, smooth, MorphTypes.MORPH_CLOSE, kernel, anchor, P.closeIterations);

    // Gradient Sobel/8 trên ảnh đã làm mờ nhẹ.
    step('GaussianBlur(gradient)');
    OpenCV.GaussianBlur(smooth, blurred, blurSize, 1);
    step('Sobel');
    OpenCV.Sobel(blurred, gxMat, DataTypes.CV_32F, 1, 0, 3, 1 / 8, 0, BorderTypes.BORDER_DEFAULT);
    OpenCV.Sobel(blurred, gyMat, DataTypes.CV_32F, 0, 1, 3, 1 / 8, 0, BorderTypes.BORDER_DEFAULT);
    step('toBuffer(gradient)');
    const gx = gxMat.toBuffer('float32').buffer;
    const gy = gyMat.toBuffer('float32').buffer;

    // Độ sáng làm mờ nhẹ để đo tương phản trong/ngoài cạnh.
    step('GaussianBlur(lum)');
    OpenCV.GaussianBlur(work, lumMat, blurSize, 1);
    const lum = Float32Array.from(lumMat.toBuffer('uint8').buffer);

    // Đoạn thẳng từ cạnh Canny với ngưỡng theo độ tương phản của chính ảnh.
    const high = Math.max(CANNY_MIN_HIGH, CANNY_HIGH_FACTOR * gradientPercentile(gx, gy, 0.97));
    step('Canny');
    OpenCV.Canny(smooth, edges, CANNY_LOW_RATIO * high, high);
    const segments = collectSegments(edges);

    const regions = collectRegions(work, bytes, P);
    step('detectFromPrepared');
    return detectFromPrepared({ w, h, gx, gy, lum, segments, regions }, P);
  } finally {
    if (resized) work.release();
    smooth.release();
    blurred.release();
    lumMat.release();
    gxMat.release();
    gyMat.release();
    edges.release();
    resizeSize.release();
    kSize.release();
    blurSize.release();
    kernel.release();
    anchor.release();
  }
}

/** Tương thích: chỉ trả 4 góc chuẩn hoá (TL, TR, BR, BL) hoặc null. */
export function findPageQuad(gray: Mat): Quad | null {
  const result = detectPage(gray);
  return result?.found && result.quad ? (result.quad as Quad) : null;
}

/** Độ sáng trung bình và phương sai Laplacian (độ nét) của ảnh xám. */
export function measureGray(gray: Mat): { brightness: number; sharpness: number } {
  const mean = Mat.create(1, 1, DataTypes.CV_64F);
  const std = Mat.create(1, 1, DataTypes.CV_64F);
  const lap = Mat.create(gray.rows, gray.cols, DataTypes.CV_64F);
  const lapMean = Mat.create(1, 1, DataTypes.CV_64F);
  const lapStd = Mat.create(1, 1, DataTypes.CV_64F);
  try {
    step('measure.meanStdDev');
    OpenCV.meanStdDev(gray, mean, std);
    step('Laplacian');
    OpenCV.Laplacian(gray, lap, DataTypes.CV_64F, 3, 1, 0, BorderTypes.BORDER_DEFAULT);
    OpenCV.meanStdDev(lap, lapMean, lapStd);
    const brightness = mean.toBuffer('float64').buffer[0];
    const sd = lapStd.toBuffer('float64').buffer[0];
    return { brightness, sharpness: sd * sd };
  } finally {
    mean.release();
    std.release();
    lap.release();
    lapMean.release();
    lapStd.release();
  }
}

/** Cắt vùng chữ nhật bao quanh trang (thu nhỏ vào trong 5% để tránh viền nền). */
export function cropToQuad(data: Uint8Array, width: number, height: number, quad: Quad) {
  const xs = quad.map((p) => p.x * width);
  const ys = quad.map((p) => p.y * height);
  const padX = (Math.max(...xs) - Math.min(...xs)) * 0.05;
  const padY = (Math.max(...ys) - Math.min(...ys)) * 0.05;
  const x0 = Math.max(0, Math.floor(Math.min(...xs) + padX));
  const y0 = Math.max(0, Math.floor(Math.min(...ys) + padY));
  const x1 = Math.min(width, Math.ceil(Math.max(...xs) - padX));
  const y1 = Math.min(height, Math.ceil(Math.max(...ys) - padY));
  const w = Math.max(1, x1 - x0);
  const h = Math.max(1, y1 - y0);
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    const start = (y0 + y) * width + x0;
    out.set(data.subarray(start, start + w), y * w);
  }
  return { data: out, width: w, height: h };
}

/**
 * Phân tích một ảnh xám đã xoay thẳng đứng, trả về số đo cho `evaluateQuality`.
 * Độ sáng và độ nét được đo trong vùng trang (không tính nền) khi tìm thấy trang.
 */
export function analyzeGray(data: Uint8Array, width: number, height: number): FrameMetrics {
  if (data == null || typeof data.length !== 'number' || data.length < width * height) {
    const kind = data == null ? String(data) : `${Object.prototype.toString.call(data)} length=${data.length}`;
    throw new Error(`dữ liệu khung hình không hợp lệ (${kind}, cần ${width}x${height})`);
  }
  step('createFromBuffer');
  let gray: Mat | null = null;
  try {
    gray = grayMatFromBytes(data, width, height);
    const quad = findPageQuad(gray);
    if (!quad) {
      return { quad, ...measureGray(gray) };
    }
    step('cropToQuad');
    const roi = cropToQuad(data, width, height, quad);
    step('createFromBuffer(roi)');
    const roiMat = grayMatFromBytes(roi.data, roi.width, roi.height);
    try {
      return { quad, ...measureGray(roiMat) };
    } finally {
      roiMat.release();
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    throw new Error(`[${stage}] ${message}`);
  } finally {
    gray?.release();
  }
}
