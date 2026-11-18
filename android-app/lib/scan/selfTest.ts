import { DataTypes, Mat, MatVector, OpenCV, PointVector } from 'react-native-fast-opencv';
import { detectPage } from './detectPage';
import { grayMatFromBytes, matInputMode } from './matInput';

type Check = { name: string; ok: boolean; detail: string };

function run(name: string, fn: () => string): Check {
  try {
    return { name, ok: true, detail: fn() };
  } catch (e) {
    return { name, ok: false, detail: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * Chạy một lần khi mở màn hình quét để biết đường nào của fast-opencv dùng được trên máy
 * này. Kết quả hiện lên màn hình giúp xác định chính xác hàm nào hỏng.
 */
export function runOpenCvSelfTest(): { summary: string; checks: Check[] } {
  const checks: Check[] = [
    run('createFromBuffer(Uint8Array)', () => {
      const bytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
      const m = Mat.createFromBuffer('uint8', 3, 4, 1, bytes);
      try {
        return `${m.rows}x${m.cols}`;
      } finally {
        m.release();
      }
    }),
    run('Mat.create(mảng số)', () => {
      const m = Mat.create(2, 2, DataTypes.CV_8U, [1, 2, 3, 4]);
      try {
        return `${m.rows}x${m.cols}`;
      } finally {
        m.release();
      }
    }),
    run('toBuffer(uint8)', () => {
      const m = Mat.create(2, 2, DataTypes.CV_8U, [1, 2, 3, 4]);
      try {
        return `len=${m.toBuffer('uint8').buffer.length}`;
      } finally {
        m.release();
      }
    }),
    run('toBuffer(float64)', () => {
      const m = Mat.create(1, 1, DataTypes.CV_64F, [7]);
      try {
        return `v=${m.toBuffer('float64').buffer[0]}`;
      } finally {
        m.release();
      }
    }),
    run('MatVector/PointVector', () => {
      const v = MatVector.create();
      const p = PointVector.create();
      try {
        return `${v.length}/${p.length}`;
      } finally {
        v.release();
        p.release();
      }
    }),
    run('meanStdDev', () => {
      const src = Mat.create(2, 2, DataTypes.CV_8U, [10, 20, 30, 40]);
      const mean = Mat.create(1, 1, DataTypes.CV_64F);
      const std = Mat.create(1, 1, DataTypes.CV_64F);
      try {
        OpenCV.meanStdDev(src, mean, std);
        return `mean=${mean.toBuffer('float64').buffer[0]}`;
      } finally {
        src.release();
        mean.release();
        std.release();
      }
    }),
    run('detectPage(trang giả)', () => {
      // Trang sáng 104x180 trên nền tối 144x256, đúng kích thước ảnh làm việc thật.
      const w = 144;
      const h = 256;
      const bytes = new Uint8Array(w * h).fill(55);
      for (let y = 40; y <= 220; y += 1) for (let x = 20; x <= 124; x += 1) bytes[y * w + x] = 215;
      const m = grayMatFromBytes(bytes, w, h);
      try {
        const t0 = Date.now();
        const r = detectPage(m);
        const ms = Date.now() - t0;
        if (!r?.found) throw new Error(`không thấy trang (score=${r ? r.score.toFixed(2) : 'null'}, ${ms}ms)`);
        return `${r.method} score=${r.score.toFixed(2)} ${ms}ms`;
      } finally {
        m.release();
      }
    }),
  ];
  const bad = checks.filter((c) => !c.ok);
  const summary = bad.length === 0
    ? `Tự kiểm tra OpenCV: đạt ${checks.length}/${checks.length} (nạp ảnh: ${matInputMode})`
    : `Tự kiểm tra OpenCV lỗi: ${bad.map((c) => `${c.name} -> ${c.detail}`).join(' | ')}`;
  return { summary, checks };
}
