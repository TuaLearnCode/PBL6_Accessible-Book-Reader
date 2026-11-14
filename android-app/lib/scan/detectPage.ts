import {
  BorderTypes,
  ContourApproximationModes,
  DataTypes,
  Mat,
  MatVector,
  MorphShapes,
  OpenCV,
  Point,
  RetrievalModes,
  Scalar,
  Size,
} from 'react-native-fast-opencv';
import { polygonArea } from './quality';
import type { FrameMetrics, Point as Pt, Quad } from './types';

/** Diện tích tối thiểu (tỷ lệ khung) để một đường viền được coi là ứng viên trang. */
const MIN_CANDIDATE_AREA = 0.15;

/** Sắp xếp 4 điểm theo thứ tự trên-trái, trên-phải, dưới-phải, dưới-trái. */
export function orderCorners(points: Pt[]): Quad {
  const bySum = [...points].sort((a, b) => a.x + a.y - (b.x + b.y));
  const byDiff = [...points].sort((a, b) => a.x - a.y - (b.x - b.y));
  const tl = bySum[0];
  const br = bySum[3];
  const bl = byDiff[0];
  const tr = byDiff[3];
  return [tl, tr, br, bl];
}

function isConvexQuad(points: Pt[]): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % 4];
    const c = points[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (cross === 0) return false;
    const s = cross > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (sign !== s) return false;
  }
  return true;
}

/**
 * Tìm trang trong ảnh xám (Mat 1 kênh): làm mờ, Canny, giãn nở nhẹ, tìm đường viền,
 * lấy đường viền lớn nhất xấp xỉ được bằng 4 góc lồi. Trả toạ độ chuẩn hoá hoặc null.
 */
export function findPageQuad(gray: Mat): Quad | null {
  const width = gray.cols;
  const height = gray.rows;
  const smooth = Mat.create(height, width, DataTypes.CV_8U);
  const edges = Mat.create(height, width, DataTypes.CV_8U);
  const dilated = Mat.create(height, width, DataTypes.CV_8U);
  const contours = MatVector.create();
  const kernelSize = Size.create(3, 3);
  const kernel = OpenCV.getStructuringElement(MorphShapes.MORPH_RECT, kernelSize);
  const anchor = Point.create(-1, -1);
  const border = Scalar.create(0);
  const blurSize = Size.create(5, 5);
  try {
    OpenCV.GaussianBlur(gray, smooth, blurSize, 0);
    OpenCV.Canny(smooth, edges, 50, 150);
    OpenCV.dilate(edges, dilated, kernel, anchor, 1, BorderTypes.BORDER_CONSTANT, border);
    OpenCV.findContours(
      dilated,
      contours,
      RetrievalModes.RETR_EXTERNAL,
      ContourApproximationModes.CHAIN_APPROX_SIMPLE,
    );

    const frameArea = width * height;
    let best: Quad | null = null;
    let bestArea = 0;
    for (let i = 0; i < contours.length; i += 1) {
      const contour = contours.get(i);
      const approx = Mat.create(1, 1, DataTypes.CV_32S);
      try {
        const area = OpenCV.contourArea(contour).value;
        if (area / frameArea < MIN_CANDIDATE_AREA || area <= bestArea) continue;
        const perimeter = OpenCV.arcLength(contour, true).value;
        OpenCV.approxPolyDP(contour, approx, 0.02 * perimeter, true);
        const { buffer } = approx.toBuffer('int32');
        if (buffer.length !== 8) continue;
        const pts: Pt[] = [];
        for (let k = 0; k < 8; k += 2) pts.push({ x: buffer[k] / width, y: buffer[k + 1] / height });
        if (!isConvexQuad(pts)) continue;
        // Bỏ các hình tứ giác suy biến gần như thẳng hàng.
        if (polygonArea(pts) < MIN_CANDIDATE_AREA) continue;
        best = orderCorners(pts);
        bestArea = area;
      } finally {
        approx.release();
        contour.release();
      }
    }
    return best;
  } finally {
    smooth.release();
    edges.release();
    dilated.release();
    contours.release();
    kernel.release();
    kernelSize.release();
    anchor.release();
    border.release();
    blurSize.release();
  }
}

/** Độ sáng trung bình và phương sai Laplacian (độ nét) của ảnh xám. */
export function measureGray(gray: Mat): { brightness: number; sharpness: number } {
  const mean = Mat.create(1, 1, DataTypes.CV_64F);
  const std = Mat.create(1, 1, DataTypes.CV_64F);
  const lap = Mat.create(gray.rows, gray.cols, DataTypes.CV_64F);
  const lapMean = Mat.create(1, 1, DataTypes.CV_64F);
  const lapStd = Mat.create(1, 1, DataTypes.CV_64F);
  try {
    OpenCV.meanStdDev(gray, mean, std);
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
  const gray = Mat.createFromBuffer('uint8', height, width, 1, data);
  try {
    const quad = findPageQuad(gray);
    if (!quad) {
      return { quad, ...measureGray(gray) };
    }
    const roi = cropToQuad(data, width, height, quad);
    const roiMat = Mat.createFromBuffer('uint8', roi.height, roi.width, 1, roi.data);
    try {
      return { quad, ...measureGray(roiMat) };
    } finally {
      roiMat.release();
    }
  } finally {
    gray.release();
  }
}
