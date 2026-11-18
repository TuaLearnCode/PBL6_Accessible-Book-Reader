/**
 * Lõi thuật toán docdetect (port TypeScript từ native/docdetect: lines.cpp, quads.cpp, scoring.cpp,
 * geometry.cpp). Thuần JS, không phụ thuộc OpenCV nên test được bằng vitest.
 *
 * Quy trình: đoạn thẳng -> gộp thành đường dài -> ghép cặp cạnh đối thành tứ giác -> thêm ứng viên từ
 * vùng màu/sáng/tối -> chấm điểm mỗi cạnh = độ phủ biên thật x tương phản trong/ngoài -> lấy cao nhất.
 */
import { DEFAULT_PARAMS, type DocParams } from './params';

export type Pt = { x: number; y: number };
export type Quad4 = [Pt, Pt, Pt, Pt];
export type Segment = [number, number, number, number];

export type DetectMethod = 'lines' | 'color' | 'bright' | 'dark';

export type Candidate = {
  quad: Quad4;
  source: DetectMethod;
  prescore: number;
  score: number;
  coverage: number[];
  contrast: number[];
  consistency: number;
  area: number;
};

/** Ảnh đã chuẩn bị cho bước chấm điểm (kích thước w x h của ảnh làm việc). */
export type Prepared = {
  w: number;
  h: number;
  /** Gradient Sobel đã chia 8, mỗi pixel một giá trị (Float32). */
  gx: Float32Array;
  gy: Float32Array;
  /** Độ sáng (kênh L) làm mờ nhẹ, dùng đo tương phản trong/ngoài cạnh. */
  lum: Float32Array;
  segments: Segment[];
  /** Ứng viên từ phân vùng màu/sáng/tối (đã là tứ giác theo toạ độ ảnh làm việc). */
  regions: { quad: Quad4; source: DetectMethod }[];
};

export type DetectResult = {
  found: boolean;
  /** Toạ độ chuẩn hoá 0..1, thứ tự TL, TR, BR, BL. */
  quad: Quad4 | null;
  score: number;
  confidence: number;
  method: DetectMethod | null;
  area: number;
  candidates: number;
  lines: Segment[];
  /** Mọi ứng viên đã chấm (toạ độ ảnh làm việc), dùng để gỡ lỗi. */
  all: Candidate[];
};

// ---------------------------------------------------------------------------------------------
// geometry.cpp
// ---------------------------------------------------------------------------------------------

export function polygonArea(q: Pt[]): number {
  let s = 0;
  for (let i = 0; i < q.length; i += 1) {
    const a = q[i];
    const b = q[(i + 1) % q.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}

export function isConvex(q: Pt[]): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i += 1) {
    const p0 = q[i];
    const p1 = q[(i + 1) % 4];
    const p2 = q[(i + 2) % 4];
    const cross = (p1.x - p0.x) * (p2.y - p1.y) - (p1.y - p0.y) * (p2.x - p1.x);
    if (cross === 0) return false;
    const s = cross > 0 ? 1 : -1;
    if (sign !== 0 && s !== sign) return false;
    sign = s;
  }
  return true;
}

/** Sắp theo chiều kim đồng hồ (trục y hướng xuống), bắt đầu từ điểm trên-trái nhất (x + y nhỏ nhất). */
export function orderClockwise(q: Pt[]): Quad4 {
  const cx = (q[0].x + q[1].x + q[2].x + q[3].x) / 4;
  const cy = (q[0].y + q[1].y + q[2].y + q[3].y) / 4;
  const idx = [0, 1, 2, 3].sort((a, b) => Math.atan2(q[a].y - cy, q[a].x - cx) - Math.atan2(q[b].y - cy, q[b].x - cx));
  let start = 0;
  for (let i = 1; i < 4; i += 1) {
    if (q[idx[i]].x + q[idx[i]].y < q[idx[start]].x + q[idx[start]].y) start = i;
  }
  return [0, 1, 2, 3].map((i) => q[idx[(start + i) % 4]]) as Quad4;
}

export function angleDiff(a: number, b: number): number {
  const d = Math.abs(a - b) % Math.PI;
  return Math.min(d, Math.PI - d);
}

// ---------------------------------------------------------------------------------------------
// lines.cpp
// ---------------------------------------------------------------------------------------------

export type Line = {
  p: Pt;
  d: Pt;
  n: Pt;
  c: number;
  angle: number;
  iv: [number, number][];
  covered: number;
};

function lineOverlap(line: Line, a: Pt, b: Pt): number {
  const ta = (a.x - line.p.x) * line.d.x + (a.y - line.p.y) * line.d.y;
  const tb = (b.x - line.p.x) * line.d.x + (b.y - line.p.y) * line.d.y;
  const lo = Math.min(ta, tb);
  const hi = Math.max(ta, tb);
  let s = 0;
  for (const [s0, e0] of line.iv) s += Math.max(0, Math.min(hi, e0) - Math.max(lo, s0));
  return s;
}

type Cluster = {
  sw: number;
  sx: number;
  sy: number;
  sxx: number;
  sxy: number;
  syy: number;
  theta: number;
  nx: number;
  ny: number;
  c: number;
  members: number[];
};

function clusterAdd(c: Cluster, x: number, y: number, w: number): void {
  c.sw += w;
  c.sx += w * x;
  c.sy += w * y;
  c.sxx += w * x * x;
  c.sxy += w * x * y;
  c.syy += w * y * y;
}

function clusterFit(c: Cluster): void {
  const mx = c.sx / c.sw;
  const my = c.sy / c.sw;
  const vxx = c.sxx / c.sw - mx * mx;
  const vxy = c.sxy / c.sw - mx * my;
  const vyy = c.syy / c.sw - my * my;
  c.theta = 0.5 * Math.atan2(2 * vxy, vxx - vyy);
  c.nx = -Math.sin(c.theta);
  c.ny = Math.cos(c.theta);
  c.c = c.nx * mx + c.ny * my;
}

/** Gộp các đoạn thẳng hàng thành đường dài (chịu được mép bị ngắt quãng / che một phần). */
export function mergeSegments(segs: Segment[], w: number, h: number, P: DocParams): Line[] {
  const side = Math.max(w, h);
  type Seg = { ax: number; ay: number; bx: number; by: number; len: number };
  const s: Seg[] = [];
  for (const [ax, ay, bx, by] of segs) {
    const len = Math.hypot(bx - ax, by - ay);
    if (len >= P.minSegment * side) s.push({ ax, ay, bx, by, len });
  }
  s.sort((x, y) => y.len - x.len);

  const clusters: Cluster[] = [];
  for (let i = 0; i < s.length; i += 1) {
    const g = s[i];
    const ang = Math.atan2(g.by - g.ay, g.bx - g.ax);
    let j = -1;
    for (let k = 0; k < clusters.length; k += 1) {
      const c = clusters[k];
      let dth = Math.abs(ang - c.theta) % Math.PI;
      dth = Math.min(dth, Math.PI - dth);
      if (dth > P.mergeAngle) continue;
      const da = Math.abs(c.nx * g.ax + c.ny * g.ay - c.c);
      const db = Math.abs(c.nx * g.bx + c.ny * g.by - c.c);
      if (Math.max(da, db) <= P.mergeDist) {
        j = k;
        break;
      }
    }
    if (j < 0) {
      j = clusters.length;
      clusters.push({ sw: 0, sx: 0, sy: 0, sxx: 0, sxy: 0, syy: 0, theta: 0, nx: 0, ny: 1, c: 0, members: [] });
    }
    const c = clusters[j];
    c.members.push(i);
    clusterAdd(c, g.ax, g.ay, g.len);
    clusterAdd(c, g.bx, g.by, g.len);
    clusterFit(c);
  }

  const lines: Line[] = [];
  for (const c of clusters) {
    const p = { x: c.sx / c.sw, y: c.sy / c.sw };
    const d = { x: c.ny, y: -c.nx };
    const n = { x: c.nx, y: c.ny };
    const ts: [number, number][] = c.members.map((i) => {
      const t0 = (s[i].ax - p.x) * d.x + (s[i].ay - p.y) * d.y;
      const t1 = (s[i].bx - p.x) * d.x + (s[i].by - p.y) * d.y;
      return [Math.min(t0, t1), Math.max(t0, t1)];
    });
    ts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const iv: [number, number][] = [];
    for (const t of ts) {
      const last = iv[iv.length - 1];
      if (last && t[0] <= last[1]) last[1] = Math.max(last[1], t[1]);
      else iv.push([t[0], t[1]]);
    }
    let covered = 0;
    for (const [a, b] of iv) covered += b - a;
    if (covered < P.minLineCover * side) continue;
    const a = Math.atan2(d.y, d.x);
    const angle = a < 0 ? a + Math.PI : a >= Math.PI ? a - Math.PI : a;
    lines.push({ p, d, n, c: c.c, angle, iv, covered });
  }
  lines.sort((a, b) => b.covered - a.covered);
  return lines.slice(0, P.maxLines);
}

// ---------------------------------------------------------------------------------------------
// quads.cpp (từ đường thẳng)
// ---------------------------------------------------------------------------------------------

export function candidatesFromLines(lines: Line[], w: number, h: number, P: DocParams): Candidate[] {
  const n = lines.length;
  const out: Candidate[] = [];
  if (n < 4) return out;
  const side = Math.max(w, h);

  const X: Pt[] = new Array(n * n);
  const ok = new Uint8Array(n * n);
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      const a = lines[i];
      const b = lines[j];
      const det = a.n.x * b.n.y - a.n.y * b.n.x;
      if (Math.abs(det) < 1e-6) continue;
      X[i * n + j] = { x: (a.c * b.n.y - a.n.y * b.c) / det, y: (a.n.x * b.c - a.c * b.n.x) / det };
      ok[i * n + j] = 1;
    }
  }

  type Pair = { i: number; j: number; ang: number };
  const pairs: Pair[] = [];
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const a = lines[i];
      const b = lines[j];
      if (angleDiff(a.angle, b.angle) > P.parallelTol) continue;
      const sign = a.n.x * b.n.x + a.n.y * b.n.y >= 0 ? 1 : -1;
      const dist = Math.abs((a.p.x - b.p.x) * a.n.x * sign + (a.p.y - b.p.y) * a.n.y * sign);
      if (dist < P.minSideSeparation * side) continue;
      const ang = 0.5 * Math.atan2(
        Math.sin(2 * a.angle) + Math.sin(2 * b.angle),
        Math.cos(2 * a.angle) + Math.cos(2 * b.angle),
      );
      pairs.push({ i, j, ang });
    }
  }

  const mx = P.cornerMargin * w;
  const my = P.cornerMargin * h;
  const minArea = P.minAreaRatio * w * h;
  for (let ia = 0; ia < pairs.length; ia += 1) {
    const pa = pairs[ia];
    for (let ib = ia + 1; ib < pairs.length; ib += 1) {
      const pb = pairs[ib];
      const a = pa.i;
      const b = pa.j;
      const c = pb.i;
      const d = pb.j;
      if (a === c || a === d || b === c || b === d) continue;
      if (Math.abs(Math.sin(pa.ang - pb.ang)) < P.minCornerAngleSin) continue;
      // Góc theo vòng: a∩c, c∩b, b∩d, d∩a. Cạnh tương ứng nằm trên đường: c, b, d, a.
      const ord = [[a, c], [c, b], [b, d], [d, a]];
      const sideLine = [c, b, d, a];
      const q: Pt[] = [];
      let good = true;
      for (let k = 0; k < 4 && good; k += 1) {
        const idx = ord[k][0] * n + ord[k][1];
        if (!ok[idx]) {
          good = false;
          break;
        }
        const pt = X[idx];
        if (pt.x < -mx || pt.x > w + mx || pt.y < -my || pt.y > h + my) good = false;
        q.push(pt);
      }
      if (!good || !isConvex(q) || polygonArea(q) < minArea) continue;
      let covered = 0;
      let perim = 0;
      for (let k = 0; k < 4; k += 1) {
        const p0 = q[k];
        const p1 = q[(k + 1) % 4];
        covered += lineOverlap(lines[sideLine[k]], p0, p1);
        perim += Math.hypot(p1.x - p0.x, p1.y - p0.y);
      }
      if (perim <= 0) continue;
      out.push({
        quad: orderClockwise(q),
        source: 'lines',
        prescore: covered / perim,
        score: 0,
        coverage: [0, 0, 0, 0],
        contrast: [0, 0, 0, 0],
        consistency: 1,
        area: 0,
      });
    }
  }
  out.sort((x, y) => y.prescore - x.prescore);
  return out.slice(0, P.prescoreKeep);
}

// ---------------------------------------------------------------------------------------------
// scoring.cpp
// ---------------------------------------------------------------------------------------------

export type ScoreContext = { w: number; h: number; gx: Float32Array; gy: Float32Array; lum: Float32Array; edgeThresh: number };

/** Phân vị `q` (0..1) của độ lớn gradient, tính bằng histogram thay vì sắp xếp toàn bộ. */
export function gradientPercentile(gx: Float32Array, gy: Float32Array, q: number): number {
  const n = gx.length;
  const BINS = 2048;
  const MAX = 256;
  const hist = new Uint32Array(BINS);
  for (let i = 0; i < n; i += 1) {
    const m = Math.hypot(gx[i], gy[i]);
    hist[Math.min(BINS - 1, Math.floor((m / MAX) * BINS))] += 1;
  }
  const target = Math.floor(q * (n - 1));
  let acc = 0;
  for (let b = 0; b < BINS; b += 1) {
    acc += hist[b];
    if (acc > target) return ((b + 0.5) / BINS) * MAX;
  }
  return 0;
}

/** Ngưỡng biên = 30% phân vị 97 của độ lớn gradient (tự thích nghi với độ tương phản của ảnh). */
export function buildContext(prep: Prepared): ScoreContext {
  const { w, h, gx, gy, lum } = prep;
  const p97 = gradientPercentile(gx, gy, 0.97);
  return { w, h, gx, gy, lum, edgeThresh: Math.max(4, 0.3 * p97) };
}

function clampi(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const v = [...values].sort((a, b) => a - b);
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : 0.5 * (v[m - 1] + v[m]);
}

type SideMetrics = { cover: number; contrast: number; hasColor: boolean; color: number };

function sideMetrics(a: Pt, b: Pt, ctx: ScoreContext, P: DocParams): SideMetrics {
  const r: SideMetrics = { cover: 0, contrast: 0, hasColor: false, color: 0 };
  const ex = b.x - a.x;
  const ey = b.y - a.y;
  const length = Math.hypot(ex, ey);
  if (length < 1) return r;
  const dx = ex / length;
  const dy = ey / length;
  const nx = -dy; // pháp tuyến hướng vào trong (tứ giác theo chiều kim đồng hồ)
  const ny = dx;
  const k = Math.max(4, Math.floor(length / P.sampleStep));
  const w1 = ctx.w - 1;
  const h1 = ctx.h - 1;
  const valid = (x: number, y: number) => x >= 0 && x <= w1 && y >= 0 && y <= h1;
  const at = (arr: Float32Array, x: number, y: number) =>
    arr[clampi(Math.round(y), 0, ctx.h - 1) * ctx.w + clampi(Math.round(x), 0, ctx.w - 1)];

  const diff: number[] = [];
  const inside: number[] = [];
  let nAssumed = 0;
  let coverSum = 0;
  for (let i = 0; i < k; i += 1) {
    const t = P.sideTrim + (1 - 2 * P.sideTrim) * (k === 1 ? 0 : i / (k - 1));
    const px = a.x + ex * t;
    const py = a.y + ey * t;
    const inX = px + nx * P.contrastOffset;
    const inY = py + ny * P.contrastOffset;
    const outX = px - nx * P.contrastOffset;
    const outY = py - ny * P.contrastOffset;
    const inOk = valid(inX, inY);
    const outOk = valid(outX, outY);
    const border = Math.min(px, py, w1 - px, h1 - py);
    const assumed = inOk && !outOk && border <= P.borderTouchPx;
    if (assumed) {
      coverSum += P.borderCredit;
      nAssumed += 1;
    } else if (inOk && outOk) {
      let gmax = 0;
      for (let o = -P.edgeWindow; o <= P.edgeWindow; o += 1) {
        const qx = px + nx * o;
        const qy = py + ny * o;
        const g = at(ctx.gx, qx, qy) * nx + at(ctx.gy, qx, qy) * ny;
        gmax = Math.max(gmax, Math.abs(g));
      }
      if (gmax >= ctx.edgeThresh) coverSum += 1;
    }
    if (inOk) {
      const ci = at(ctx.lum, inX, inY);
      inside.push(ci);
      if (outOk) diff.push(Math.abs(ci - at(ctx.lum, outX, outY)));
    }
  }
  r.cover = coverSum / k;
  r.contrast = median(diff);
  if (nAssumed / k > 0.5) r.contrast = Math.max(r.contrast, P.contrastFull * P.borderCredit);
  if (inside.length > 0) {
    r.hasColor = true;
    r.color = median(inside);
  }
  return r;
}

export function scoreQuad(c: Candidate, ctx: ScoreContext, P: DocParams): void {
  const ss: number[] = [];
  const cols: number[] = [];
  let lsum = 0;
  let wsum = 0;
  let smin = 1e9;
  for (let i = 0; i < 4; i += 1) {
    const a = c.quad[i];
    const b = c.quad[(i + 1) % 4];
    const m = sideMetrics(a, b, ctx, P);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    c.coverage[i] = m.cover;
    c.contrast[i] = Math.min(1, m.contrast / P.contrastFull);
    ss[i] = c.coverage[i] * c.contrast[i];
    if (m.hasColor) cols.push(m.color);
    lsum += len;
    wsum += ss[i] * len;
    smin = Math.min(smin, ss[i]);
  }
  const mean = wsum / Math.max(lsum, 1e-6);
  const overall = 0.65 * mean + 0.35 * smin;

  // Độ sáng phía trong 4 cạnh phải giống nhau (cùng là mặt giấy); lệch nhiều = tứ giác vắt qua nhiều vật.
  let consistency = 1;
  if (cols.length >= 2) {
    let spread = 0;
    for (let i = 0; i < cols.length; i += 1) {
      for (let j = i + 1; j < cols.length; j += 1) spread = Math.max(spread, Math.abs(cols[i] - cols[j]));
    }
    consistency = 1 - Math.min(0.4, Math.max(0, (spread - 15) / 40));
  }
  const area = polygonArea(c.quad) / (ctx.w * ctx.h);
  const sizeFactor = 0.9 + 0.1 * Math.min(1, area / 0.4);
  c.consistency = consistency;
  c.area = area;
  c.score = overall * consistency * sizeFactor;
}

// ---------------------------------------------------------------------------------------------
// detect.cpp (phần sau khi đã có Prepared)
// ---------------------------------------------------------------------------------------------

export function detectFromPrepared(prep: Prepared, P: DocParams = DEFAULT_PARAMS): DetectResult {
  const { w, h } = prep;
  const lines = mergeSegments(prep.segments, w, h, P);
  const ctx = buildContext(prep);
  const cands = candidatesFromLines(lines, w, h, P);
  for (const r of prep.regions) {
    cands.push({
      quad: r.quad, source: r.source, prescore: 0, score: 0,
      coverage: [0, 0, 0, 0], contrast: [0, 0, 0, 0], consistency: 1, area: 0,
    });
  }
  let best = -1;
  for (let i = 0; i < cands.length; i += 1) {
    scoreQuad(cands[i], ctx, P);
    if (best < 0 || cands[i].score > cands[best].score) best = i;
  }

  const lineSegs: Segment[] = lines.slice(0, 32).map((ln) => {
    const p0 = { x: ln.p.x + ln.d.x * ln.iv[0][0], y: ln.p.y + ln.d.y * ln.iv[0][0] };
    const last = ln.iv[ln.iv.length - 1][1];
    const p1 = { x: ln.p.x + ln.d.x * last, y: ln.p.y + ln.d.y * last };
    return [p0.x / w, p0.y / h, p1.x / w, p1.y / h];
  });
  const result: DetectResult = {
    found: false, quad: null, score: 0, confidence: 0, method: null, area: 0, candidates: cands.length, lines: lineSegs, all: cands,
  };
  if (best < 0) return result;
  const c = cands[best];
  result.score = c.score;
  if (c.score < P.minScore) return result;
  result.found = true;
  result.method = c.source;
  result.area = c.area;
  result.confidence = Math.min(1, c.score / P.confidenceFull);
  result.quad = c.quad.map((p) => ({
    x: clampi(p.x, 0, w) / w,
    y: clampi(p.y, 0, h) / h,
  })) as Quad4;
  return result;
}
