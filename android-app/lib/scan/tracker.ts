/**
 * Theo dõi tứ giác tài liệu qua các lần detect — port nguyên doclayout/Scan/App/web/tracker.js:
 *  - Chỉ hiện khung khi thấy cùng một tài liệu `confirmHits` lần liên tiếp (lọc báo nhầm lẻ tẻ).
 *  - Lọc One Euro theo tốc độ: đứng yên thì lọc mạnh (hết rung), đang di chuyển thì gần như không lọc (không trễ).
 *  - Kết quả có góc lệch nhiều nhất ≥ jumpDist so với khung hiện tại phải được xác nhận lại: một lần chọn nhầm
 *    tứ giác khác (thường chỉ lệch 1-2 góc) bị bỏ qua.
 *  - Mất dấu thì giữ khung `holdMs` rồi mờ dần, không tắt phụt.
 *  - "Đứng yên" khi các lần detect nằm gần một mốc liên tục trong `steadyMs` (có độ trễ khi thoát) — điều kiện tự chụp.
 * Toạ độ góc: mảng 8 số [x0,y0,...,x3,y3] chuẩn hoá 0..1, thứ tự TL, TR, BR, BL. Thời gian truyền vào (ms) để test.
 */

export type Corners = number[];

export const TRACKER_DEFAULTS = {
  confirmHits: 2,
  jumpDist: 0.05, // theo góc lệch nhiều nhất: ứng viên sai thường chỉ lệch 1-2 góc
  holdMs: 450,
  fadeMs: 220,
  steadyDist: 0.017, // ~18 px trên màn 1080 px: chừa rung tay, nhịp tim, hơi thở
  steadyExitDist: 0.03, // ~32 px, rộng hơn ngưỡng vào: đã xanh thì phải dời máy thật mới mất
  steadyMs: 500,
  // Bộ lọc One Euro; giá trị chọn bằng dò lưới trên video SmartDoc + kịch bản đứng yên (Core trang /video).
  minCutoff: 0.2, // Hz: tần số cắt khi đứng yên (thấp = lọc mạnh)
  beta: 40, // tần số cắt tăng theo tốc độ (đơn vị ảnh / giây)
  dCutoff: 1.0, // Hz: lọc ước lượng tốc độ
  glideMs: 25, // khung vẽ trượt tới vị trí mới thay vì nhảy theo nhịp detect
};

export type TrackerOptions = typeof TRACKER_DEFAULTS;

export type TrackerState = {
  o: TrackerOptions;
  target: Corners | null; // vị trí đã lọc
  vel: number[] | null; // vận tốc đã lọc (đơn vị ảnh / ms)
  display: Corners | null;
  pending: Corners | null;
  pendingHits: number;
  anchor: Corners | null;
  lastSeen: number;
  steadySince: number;
  opacity: number;
  steadyMix: number;
};

export type TrackerFrame = {
  quad: Corners | null;
  opacity: number;
  visible: boolean;
  steady: boolean;
  steadyMix: number;
};

export function createTracker(options: Partial<TrackerOptions> = {}): TrackerState {
  return {
    o: { ...TRACKER_DEFAULTS, ...options },
    target: null,
    vel: null,
    display: null,
    pending: null,
    pendingHits: 0,
    anchor: null,
    lastSeen: -Infinity,
    steadySince: Infinity,
    opacity: 0,
    steadyMix: 0,
  };
}

/** Khoảng cách trung bình giữa các góc tương ứng. */
export function dist(a: Corners, b: Corners): number {
  let s = 0;
  for (let i = 0; i < 8; i += 2) s += Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1]);
  return s / 4;
}

/** Khoảng cách của góc lệch nhiều nhất. */
export function maxDist(a: Corners, b: Corners): number {
  let m = 0;
  for (let i = 0; i < 8; i += 2) m = Math.max(m, Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1]));
  return m;
}

function lerp(a: Corners, b: Corners, k: number): Corners {
  const r = new Array<number>(8);
  for (let i = 0; i < 8; i++) r[i] = a[i] + (b[i] - a[i]) * k;
  return r;
}

export function area(q: Corners): number {
  let s = 0;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    s += q[i * 2] * q[j * 2 + 1] - q[j * 2] * q[i * 2 + 1];
  }
  return Math.abs(s) / 2;
}

/** Hệ số làm mịn của bộ lọc thông thấp bậc 1 với tần số cắt `hz` sau `dtMs`. */
function alpha(hz: number, dtMs: number): number {
  const tau = 1000 / (2 * Math.PI * hz);
  return 1 / (1 + tau / dtMs);
}

/** Đếm số lần liên tiếp thấy cùng một tứ giác mới; trả true khi đủ để chấp nhận. */
function confirm(t: TrackerState, q: Corners): boolean {
  if (t.pending && maxDist(q, t.pending) < t.o.jumpDist) t.pendingHits++;
  else t.pendingHits = 1;
  t.pending = q;
  if (t.pendingHits < t.o.confirmHits) return false;
  t.pending = null;
  t.pendingHits = 0;
  return true;
}

/** Nạp một kết quả detect: corners = mảng 8 số hoặc null khi không thấy. */
export function updateTracker(t: TrackerState, corners: Corners | null, now: number): void {
  const o = t.o;
  if (!corners) {
    t.pending = null;
    t.pendingHits = 0;
    t.anchor = null;
    t.steadySince = Infinity;
    return;
  }
  const q = corners.slice(0, 8);
  if (!t.target || maxDist(q, t.target) >= o.jumpDist) {
    // Tài liệu mới (hoặc đã dời hẳn chỗ): chờ xác nhận; trong lúc chờ, khung cũ vẫn giữ theo holdMs.
    if (!confirm(t, q)) return;
    if (!t.display || t.opacity < 0.05) t.display = q.slice();
    t.target = q.slice(); // bản sao: target được lọc tại chỗ, không được kéo theo anchor
    t.vel = [0, 0, 0, 0, 0, 0, 0, 0];
    t.steadySince = now;
  } else {
    t.pending = null;
    t.pendingHits = 0;
    const dt = Math.max(1, now - t.lastSeen);
    // Vận tốc thô -> lọc; tốc độ (trung bình 4 góc, đơn vị ảnh / giây) quyết định tần số cắt.
    const ad = alpha(o.dCutoff, dt);
    const vel = t.vel!;
    let speed = 0;
    for (let i = 0; i < 8; i++) vel[i] += ((q[i] - t.target[i]) / dt - vel[i]) * ad;
    for (let c = 0; c < 8; c += 2) speed += Math.hypot(vel[c], vel[c + 1]) * 1000;
    speed /= 4;
    const a = alpha(o.minCutoff + o.beta * speed, dt);
    for (let j = 0; j < 8; j++) t.target[j] += (q[j] - t.target[j]) * a;
  }
  // So với mốc (không phải lần trước) để trôi chậm vẫn bị phát hiện; ngưỡng thoát rộng hơn ngưỡng vào
  // để trạng thái "đứng yên" không nhấp nháy vì nhiễu detect.
  const limit = now - t.steadySince >= o.steadyMs ? o.steadyExitDist : o.steadyDist;
  if (!t.anchor || dist(q, t.anchor) > limit) {
    t.anchor = q;
    t.steadySince = now;
  }
  t.lastSeen = now;
}

/** Tiến khung hiển thị tới thời điểm `now` (gọi mỗi lần vẽ). */
export function stepTracker(t: TrackerState, now: number, dt: number): TrackerFrame {
  const o = t.o;
  const since = now - t.lastSeen;
  if (t.target && since > o.holdMs + o.fadeMs) {
    t.target = null;
    t.vel = null;
    t.anchor = null;
    t.steadySince = Infinity;
  }
  const visible = !!t.target && since <= o.holdMs;
  const steady = visible && now - t.steadySince >= o.steadyMs;
  const fade = Math.min(1, dt / o.fadeMs);
  t.opacity += ((visible ? 1 : 0) - t.opacity) * fade;
  if (t.opacity < 0.01 && !t.target) {
    t.opacity = 0;
    t.display = null;
  }
  t.steadyMix += ((steady ? 1 : 0) - t.steadyMix) * Math.min(1, dt / 160);
  if (t.target) {
    t.display = t.display && o.glideMs > 0 ? lerp(t.display, t.target, 1 - Math.exp(-dt / o.glideMs)) : t.target.slice();
  }
  return { quad: t.display, opacity: t.opacity, visible, steady, steadyMix: t.steadyMix };
}

/** Tứ giác đang theo dõi (đã lọc) nếu còn hiệu lực, dùng cho gợi ý và làm gợi ý khi chụp. */
export function currentTracked(t: TrackerState, now: number): Corners | null {
  return t.target && now - t.lastSeen <= t.o.holdMs ? t.target.slice() : null;
}

/**
 * Tiến độ 0..1 tới lúc Tracker báo "đứng yên" (`steadyMs`), tăng đều theo thời gian: dùng cho thanh tiến độ tự chụp.
 * Mất dấu, chưa có khung hoặc vừa dời máy thì về 0.
 */
export function steadyProgress(t: TrackerState, now: number): number {
  if (!t.target || now - t.lastSeen > t.o.holdMs || !Number.isFinite(t.steadySince)) return 0;
  return Math.min(1, Math.max(0, (now - t.steadySince) / t.o.steadyMs));
}
