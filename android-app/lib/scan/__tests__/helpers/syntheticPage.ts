/**
 * Ảnh RGBA tổng hợp cho test e2e: trang giấy sáng có dòng chữ trên nền tối có hoa văn nhẹ, theo một tứ giác lồi
 * (toạ độ chuẩn hoá TL, TR, BR, BL; được phép ra ngoài 0..1 để mô phỏng trang bị cắt).
 */
export type SyntheticOptions = {
  /** Hệ số độ sáng (1 = bình thường). */
  light?: number;
  /** Làm nhoè (mô phỏng ảnh mất nét). */
  blur?: boolean;
};

export const FRAME_W = 144;
export const FRAME_H = 256; // dọc, cạnh dài 256 như THRESHOLDS.analysisLongSide

export function renderPage(
  quad: number[] | null,
  { light = 1, blur = false }: SyntheticOptions = {},
  w = FRAME_W,
  h = FRAME_H,
): Uint8Array {
  const img = new Uint8Array(w * h * 4);
  const inside = (x: number, y: number) => {
    if (!quad) return false;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const ax = quad[i * 2] * w;
      const ay = quad[i * 2 + 1] * h;
      const bx = quad[j * 2] * w;
      const by = quad[j * 2 + 1] * h;
      if ((bx - ax) * (y - ay) - (by - ay) * (x - ax) < 0) return false;
    }
    return true;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const page = inside(x + 0.5, y + 0.5);
      let v = page ? 235 : 60 + ((x * 7 + y * 13) % 9);
      if (page && y % 12 < 2 && x % 20 < 14) v = 40; // dòng chữ
      const o = (y * w + x) * 4;
      img[o] = v * light;
      img[o + 1] = v * light;
      img[o + 2] = v * 0.95 * light;
      img[o + 3] = 255;
    }
  }
  if (blur) {
    for (let k = 0; k < 6; k++) {
      for (let i = w * 4; i < img.length - w * 4; i++) {
        if (i % 4 !== 3) img[i] = (img[i - 4] + img[i + 4] + img[i - w * 4] + img[i + w * 4]) >> 2;
      }
    }
  }
  return img;
}

/** Ảnh gần như phẳng, tối (camera bị che). */
export function renderCovered(w = FRAME_W, h = FRAME_H): Uint8Array {
  const img = new Uint8Array(w * h * 4);
  for (let i = 0; i < img.length; i += 4) {
    img[i] = img[i + 1] = img[i + 2] = 8;
    img[i + 3] = 255;
  }
  return img;
}

/**
 * Sách mở hai trang: hình chữ nhật [x0, y0, x1, y1] (chuẩn hoá) chia đôi bởi gáy sách hơi tối ở giữa, mỗi nửa có
 * dòng chữ riêng.
 */
export function renderSpread(box: [number, number, number, number], w = FRAME_W, h = FRAME_H): Uint8Array {
  const [x0, y0, x1, y1] = box;
  const mid = (x0 + x1) / 2;
  const img = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = (x + 0.5) / w;
      const ny = (y + 0.5) / h;
      const inside = nx >= x0 && nx <= x1 && ny >= y0 && ny <= y1;
      let v = inside ? 235 : 60 + ((x * 7 + y * 13) % 9);
      if (inside) {
        const d = Math.abs(nx - mid) * w;
        if (d < 4) v = 235 - 120 * (1 - d / 4); // bóng gáy sách
        const lx = nx < mid ? (nx - x0) / (mid - x0) : (nx - mid) / (x1 - mid);
        if (y % 12 < 2 && lx > 0.08 && lx < 0.92 && x % 20 < 14) v = 40;
      }
      const o = (y * w + x) * 4;
      img[o] = v;
      img[o + 1] = v;
      img[o + 2] = v * 0.95;
      img[o + 3] = 255;
    }
  }
  return img;
}
