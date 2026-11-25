import { THRESHOLDS } from './thresholds';
import type { Direction, FrameMetrics, Geometry, Point, QualityResult, Quad } from './types';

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
 * Độ méo phối cảnh: lệch tỷ lệ giữa hai cạnh đối (trên/dưới, trái/phải).
 * Trang chỉ xoay trong mặt phẳng vẫn có cạnh đối bằng nhau nên skew gần 0;
 * trang chụp xiên có cạnh đối khác nhau nên skew lớn dù tilt nhỏ.
 */
export function perspectiveSkew(quad: Quad, aspect: number): number {
  const len = (a: Point, b: Point) => Math.hypot((a.x - b.x) * aspect, a.y - b.y);
  const ratio = (a: number, b: number) => (Math.max(a, b) === 0 ? 0 : 1 - Math.min(a, b) / Math.max(a, b));
  const horizontal = ratio(len(quad[0], quad[1]), len(quad[3], quad[2]));
  const vertical = ratio(len(quad[0], quad[3]), len(quad[1], quad[2]));
  return Math.max(horizontal, vertical);
}

export function computeGeometry(quad: Quad, aspect = 9 / 16): Geometry {
  const center = centroid(quad);
  return {
    coverage: polygonArea(quad),
    offsetX: center.x - 0.5,
    offsetY: center.y - 0.5,
    tiltDeg: tiltDegrees(quad, aspect),
    skew: perspectiveSkew(quad, aspect),
  };
}

/**
 * Hướng cần dịch điện thoại khi trang chạm mép khung: trang tràn ra mép nào thì dịch điện thoại về
 * phía đó. Trả null nếu không góc nào sát mép.
 */
export function cutOffDirection(quad: Quad, margin: number = THRESHOLDS.edgeMargin): Direction | null {
  const xs = quad.map((p) => p.x);
  const ys = quad.map((p) => p.y);
  const gaps: [Direction, number][] = [
    ['left', Math.min(...xs)],
    ['right', 1 - Math.max(...xs)],
    ['up', Math.min(...ys)],
    ['down', 1 - Math.max(...ys)],
  ];
  const touching = gaps.filter(([, gap]) => gap < margin).sort((a, b) => a[1] - b[1]);
  return touching.length > 0 ? touching[0][0] : null;
}

/**
 * Đánh giá một khung hình theo thứ tự ưu tiên: camera bị che, không có trang, thiếu sáng, nhoè,
 * khoảng cách, trang bị cắt, lệch tâm, nghiêng, méo phối cảnh. Chỉ trả READY khi mọi điều kiện đều đạt.
 */
export function evaluateQuality(metrics: FrameMetrics, aspect = 9 / 16): QualityResult {
  const { quad, brightness, sharpness } = metrics;
  if (!quad) return { state: metrics.blocked ? 'BLOCKED' : 'NO_PAGE' };
  if (brightness < THRESHOLDS.minBrightness) return { state: 'TOO_DARK' };
  if (sharpness < THRESHOLDS.minSharpness) return { state: 'BLUR' };

  const coverage = polygonArea(quad);
  if (coverage < THRESHOLDS.minCoverage) return { state: 'TOO_FAR' };
  if (coverage > THRESHOLDS.maxCoverage) return { state: 'TOO_CLOSE' };

  const cut = cutOffDirection(quad);
  if (cut) return { state: 'CUT_OFF', direction: cut };

  const center = centroid(quad);
  const dx = center.x - 0.5;
  const dy = center.y - 0.5;
  if (Math.abs(dx) > THRESHOLDS.maxCenterOffset || Math.abs(dy) > THRESHOLDS.maxCenterOffset) {
    // Trang lệch về bên nào thì cần dịch điện thoại về bên đó để đưa trang vào giữa.
    if (Math.abs(dx) >= Math.abs(dy)) return { state: 'OFF_CENTER', direction: dx > 0 ? 'right' : 'left' };
    return { state: 'OFF_CENTER', direction: dy > 0 ? 'down' : 'up' };
  }

  if (tiltDegrees(quad, aspect) > THRESHOLDS.maxTiltDeg) return { state: 'TILT' };
  if (perspectiveSkew(quad, aspect) > THRESHOLDS.maxSkew) return { state: 'PERSPECTIVE' };
  return { state: 'READY' };
}
