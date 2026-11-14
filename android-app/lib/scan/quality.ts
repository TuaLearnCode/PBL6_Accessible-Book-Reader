import { THRESHOLDS } from './thresholds';
import type { FrameMetrics, Point, QualityResult, Quad } from './types';

export function polygonArea(points: Point[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

export function centroid(quad: Quad): Point {
  return {
    x: (quad[0].x + quad[1].x + quad[2].x + quad[3].x) / 4,
    y: (quad[0].y + quad[1].y + quad[2].y + quad[3].y) / 4,
  };
}

/**
 * Góc nghiêng (độ, 0..90) lớn nhất của cạnh trên và cạnh dưới so với phương ngang.
 * `aspect` là tỷ lệ rộng/cao của khung, dùng để đưa toạ độ chuẩn hoá về cùng thang đo.
 */
export function tiltDegrees(quad: Quad, aspect: number): number {
  const angle = (a: Point, b: Point) => {
    const deg = Math.abs((Math.atan2((b.y - a.y), (b.x - a.x) * aspect) * 180) / Math.PI);
    return deg > 90 ? 180 - deg : deg;
  };
  return Math.max(angle(quad[0], quad[1]), angle(quad[3], quad[2]));
}

/**
 * Đánh giá một khung hình theo thứ tự ưu tiên: không có trang, thiếu sáng, nhoè,
 * khoảng cách, lệch tâm, nghiêng. Chỉ trả READY khi mọi điều kiện đều đạt.
 */
export function evaluateQuality(metrics: FrameMetrics, aspect = 9 / 16): QualityResult {
  const { quad, brightness, sharpness } = metrics;
  if (!quad) return { state: 'NO_PAGE' };
  if (brightness < THRESHOLDS.minBrightness) return { state: 'TOO_DARK' };
  if (sharpness < THRESHOLDS.minSharpness) return { state: 'BLUR' };

  const coverage = polygonArea(quad);
  if (coverage < THRESHOLDS.minCoverage) return { state: 'TOO_FAR' };
  if (coverage > THRESHOLDS.maxCoverage) return { state: 'TOO_CLOSE' };

  const center = centroid(quad);
  const dx = center.x - 0.5;
  const dy = center.y - 0.5;
  if (Math.abs(dx) > THRESHOLDS.maxCenterOffset || Math.abs(dy) > THRESHOLDS.maxCenterOffset) {
    // Trang lệch về bên nào thì cần dịch điện thoại về bên đó để đưa trang vào giữa.
    if (Math.abs(dx) >= Math.abs(dy)) return { state: 'OFF_CENTER', direction: dx > 0 ? 'right' : 'left' };
    return { state: 'OFF_CENTER', direction: dy > 0 ? 'down' : 'up' };
  }

  if (tiltDegrees(quad, aspect) > THRESHOLDS.maxTiltDeg) return { state: 'TILT' };
  return { state: 'READY' };
}
