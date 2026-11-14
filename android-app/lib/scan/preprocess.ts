import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import {
  BorderTypes,
  ColorConversionCodes,
  DataTypes,
  DecompTypes,
  InterpolationFlags,
  Mat,
  OpenCV,
  Point2f,
  Point2fVector,
  Scalar,
  Size,
} from 'react-native-fast-opencv';
import { MAX_UPLOAD_BYTES } from '../pickers';
import { findPageQuad, measureGray } from './detectPage';
import type { Quad } from './types';

/** Cạnh dài tối đa của ảnh gửi đi OCR. */
const MAX_SIDE = 2000;
/** Chiều rộng ảnh xám dùng để tìm lại trang trên ảnh chụp. */
const DETECT_WIDTH = 400;
/** Dưới mức độ lệch chuẩn này ảnh bị coi là thiếu tương phản. */
const LOW_CONTRAST_STD = 45;

export type PreprocessResult = {
  uri: string;
  name: string;
  mimeType: 'image/jpeg';
  size: number | null;
  /** True nếu đã cắt và sửa phối cảnh theo trang tìm được. */
  cropped: boolean;
};

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function stripDataPrefix(base64: string): string {
  const comma = base64.indexOf(',');
  return base64.startsWith('data:') && comma >= 0 ? base64.slice(comma + 1) : base64;
}

/** Cắt đúng vùng trang, sửa phối cảnh và tăng tương phản nhẹ khi ảnh nhạt. */
function cropAndEnhance(color: Mat, quad: Quad): Mat {
  const w = color.cols;
  const h = color.rows;
  const [tl, tr, br, bl] = quad.map((p) => ({ x: p.x * w, y: p.y * h }));
  const outW = Math.max(1, Math.round(Math.max(dist(tl, tr), dist(bl, br))));
  const outH = Math.max(1, Math.round(Math.max(dist(tl, bl), dist(tr, br))));

  const src = Point2fVector.create([
    Point2f.create(tl.x, tl.y),
    Point2f.create(tr.x, tr.y),
    Point2f.create(br.x, br.y),
    Point2f.create(bl.x, bl.y),
  ]);
  const dst = Point2fVector.create([
    Point2f.create(0, 0),
    Point2f.create(outW - 1, 0),
    Point2f.create(outW - 1, outH - 1),
    Point2f.create(0, outH - 1),
  ]);
  const transform = OpenCV.getPerspectiveTransform(src, dst, DecompTypes.DECOMP_LU);
  const warped = Mat.create(outH, outW, DataTypes.CV_8UC3);
  const size = Size.create(outW, outH);
  const border = Scalar.create(255, 255, 255, 255);
  try {
    OpenCV.warpPerspective(
      color,
      warped,
      transform,
      size,
      InterpolationFlags.INTER_LINEAR,
      BorderTypes.BORDER_REPLICATE,
      border,
    );
    return warped;
  } finally {
    src.release();
    dst.release();
    transform.release();
    size.release();
    border.release();
  }
}

function enhanceIfFlat(image: Mat): void {
  const gray = Mat.create(image.rows, image.cols, DataTypes.CV_8U);
  try {
    OpenCV.cvtColor(image, gray, ColorConversionCodes.COLOR_BGR2GRAY);
    const { brightness } = measureGray(gray);
    const std = Mat.create(1, 1, DataTypes.CV_64F);
    const mean = Mat.create(1, 1, DataTypes.CV_64F);
    try {
      OpenCV.meanStdDev(gray, mean, std);
      if (std.toBuffer('float64').buffer[0] < LOW_CONTRAST_STD) {
        // Kéo giãn tương phản quanh mức sáng hiện tại.
        OpenCV.convertScaleAbs(image, image, 1.3, 128 - 1.3 * brightness);
      }
    } finally {
      std.release();
      mean.release();
    }
  } finally {
    gray.release();
  }
}

/**
 * Tiền xử lý ảnh chụp cho OCR: chuẩn hoá hướng (EXIF) và kích thước, tìm lại trang trên ảnh
 * chụp để cắt + sửa phối cảnh, tăng tương phản khi cần, nén JPEG dưới giới hạn upload.
 * Không tìm được trang (hoặc OpenCV lỗi) thì chỉ xoay/nén ảnh gốc.
 */
export async function preprocessPhoto(photoPath: string): Promise<PreprocessResult> {
  const sourceUri = photoPath.startsWith('file://') ? photoPath : `file://${photoPath}`;
  // Bước 1: áp dụng EXIF và thu nhỏ để xử lý nhanh.
  const base = await manipulateAsync(sourceUri, [{ resize: { width: MAX_SIDE } }], {
    compress: 0.92,
    format: SaveFormat.JPEG,
    base64: true,
  });

  let workUri = base.uri;
  let cropped = false;
  if (base.base64) {
    let color: Mat | null = null;
    let result: Mat | null = null;
    try {
      color = Mat.createFromBase64(stripDataPrefix(base.base64));
      const small = Mat.create(1, 1, DataTypes.CV_8U);
      const gray = Mat.create(color.rows, color.cols, DataTypes.CV_8U);
      const smallSize = Size.create(DETECT_WIDTH, Math.round((DETECT_WIDTH * color.rows) / color.cols));
      try {
        OpenCV.cvtColor(color, gray, ColorConversionCodes.COLOR_BGR2GRAY);
        OpenCV.resize(gray, small, smallSize, 0, 0, InterpolationFlags.INTER_AREA);
        const quad = findPageQuad(small);
        if (quad) {
          result = cropAndEnhance(color, quad);
          enhanceIfFlat(result);
          const outPath = `${base.uri.replace(/\.[^./]+$/, '')}-page.jpg`.replace('file://', '');
          result.saveToFile(outPath, 'jpeg', 92);
          workUri = `file://${outPath}`;
          cropped = true;
        }
      } finally {
        small.release();
        gray.release();
        smallSize.release();
      }
    } catch {
      // OpenCV không dùng được: giữ ảnh đã chuẩn hoá hướng.
      workUri = base.uri;
      cropped = false;
    } finally {
      color?.release();
      result?.release();
    }
  }

  // Bước cuối: nén, hạ kích thước nếu vượt giới hạn upload.
  let width = MAX_SIDE;
  let compress = 0.85;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const out = await manipulateAsync(workUri, [{ resize: { width } }], {
      compress,
      format: SaveFormat.JPEG,
    });
    const info = await fetch(out.uri).then((r) => r.blob()).catch(() => null);
    const size = info ? info.size : null;
    if (size == null || size <= MAX_UPLOAD_BYTES) {
      return { uri: out.uri, name: `trang-${Date.now()}.jpg`, mimeType: 'image/jpeg', size, cropped };
    }
    width = Math.round(width * 0.8);
    compress = Math.max(0.6, compress - 0.1);
  }
  throw new Error('Không thể nén ảnh xuống dưới 20MB.');
}
