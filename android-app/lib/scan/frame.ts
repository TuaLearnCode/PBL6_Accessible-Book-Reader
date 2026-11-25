import type { CameraOrientation } from 'react-native-vision-camera';

/** Một mặt phẳng của khung YUV_420_888: dữ liệu, số byte mỗi hàng và bước giữa hai mẫu liền kề. */
export type YuvPlane = { data: Uint8Array; rowStride: number; pixelStride: number };

export type RgbaFrame = { data: Uint8Array; width: number; height: number };

/**
 * Lấy mẫu khung YUV thành ảnh RGBA nhỏ (cạnh dài ≈ `targetLongSide`), đồng thời xoay thẳng đứng theo
 * `orientation`. docdetect_v3 dùng màu (Lab) để chấm điểm cạnh trang nên cần ảnh màu, không chỉ kênh Y.
 * Thiếu mặt phẳng U/V thì dùng ảnh xám (R = G = B = Y). Chạy được trong worklet nên chỉ dùng JS thuần.
 */
export function downsampleRgba(
  y: YuvPlane,
  u: YuvPlane | null,
  v: YuvPlane | null,
  srcWidth: number,
  srcHeight: number,
  orientation: CameraOrientation,
  targetLongSide: number,
): RgbaFrame {
  'worklet';
  const rotated = orientation === 'left' || orientation === 'right';
  const uprightWidth = rotated ? srcHeight : srcWidth;
  const uprightHeight = rotated ? srcWidth : srcHeight;
  const step = Math.max(1, Math.floor(Math.max(uprightWidth, uprightHeight) / targetLongSide));
  const width = Math.floor(uprightWidth / step);
  const height = Math.floor(uprightHeight / step);
  const data = new Uint8Array(width * height * 4);
  const color = u !== null && v !== null;
  const up = u as YuvPlane;
  const vp = v as YuvPlane;
  const uLen = color ? up.data.length : 0;
  const vLen = color ? vp.data.length : 0;

  for (let oy = 0; oy < height; oy += 1) {
    const uy = oy * step;
    for (let ox = 0; ox < width; ox += 1) {
      const ux = ox * step;
      let sx: number;
      let sy: number;
      if (orientation === 'right') {
        // Xoay 90° theo chiều kim đồng hồ.
        sx = uy;
        sy = srcHeight - 1 - ux;
      } else if (orientation === 'left') {
        sx = srcWidth - 1 - uy;
        sy = ux;
      } else if (orientation === 'down') {
        sx = srcWidth - 1 - ux;
        sy = srcHeight - 1 - uy;
      } else {
        sx = ux;
        sy = uy;
      }
      const luma = y.data[sy * y.rowStride + sx * y.pixelStride];
      let r = luma;
      let g = luma;
      let b = luma;
      if (color) {
        const cx = sx >> 1;
        const cy = sy >> 1;
        const ui = cy * up.rowStride + cx * up.pixelStride;
        const vi = cy * vp.rowStride + cx * vp.pixelStride;
        // Mặt phẳng U/V xen kẽ thường thiếu byte cuối: ngoài phạm vi thì coi như không màu.
        const cb = (ui < uLen ? up.data[ui] : 128) - 128;
        const cr = (vi < vLen ? vp.data[vi] : 128) - 128;
        r = luma + 1.402 * cr;
        g = luma - 0.344136 * cb - 0.714136 * cr;
        b = luma + 1.772 * cb;
      }
      const o = (oy * width + ox) * 4;
      data[o] = r < 0 ? 0 : r > 255 ? 255 : r;
      data[o + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
      data[o + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
      data[o + 3] = 255;
    }
  }
  return { data, width, height };
}

/**
 * Độ sáng trung bình (0..255) của vùng trang trong ảnh RGBA: hình chữ nhật bao 4 góc, thu vào 5%
 * mỗi phía để không tính nền. Không có trang thì đo cả khung.
 */
export function pageBrightness(
  rgba: Uint8Array,
  width: number,
  height: number,
  quad: { x: number; y: number }[] | null,
): number {
  let x0 = 0;
  let y0 = 0;
  let x1 = width;
  let y1 = height;
  if (quad) {
    const xs = quad.map((p) => p.x * width);
    const ys = quad.map((p) => p.y * height);
    const padX = (Math.max(...xs) - Math.min(...xs)) * 0.05;
    const padY = (Math.max(...ys) - Math.min(...ys)) * 0.05;
    x0 = Math.max(0, Math.floor(Math.min(...xs) + padX));
    y0 = Math.max(0, Math.floor(Math.min(...ys) + padY));
    x1 = Math.min(width, Math.ceil(Math.max(...xs) - padX));
    y1 = Math.min(height, Math.ceil(Math.max(...ys) - padY));
    if (x1 <= x0 || y1 <= y0) {
      x0 = 0;
      y0 = 0;
      x1 = width;
      y1 = height;
    }
  }
  let sum = 0;
  let count = 0;
  for (let yy = y0; yy < y1; yy += 1) {
    for (let xx = x0; xx < x1; xx += 1) {
      const o = (yy * width + xx) * 4;
      sum += 0.299 * rgba[o] + 0.587 * rgba[o + 1] + 0.114 * rgba[o + 2];
      count += 1;
    }
  }
  return count === 0 ? 0 : sum / count;
}
