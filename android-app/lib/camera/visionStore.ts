/**
 * Quy tắc lưu mô tả ChatGPT của các vùng hình / biểu đồ / công thức / bảng trong tài liệu trên máy
 * (thuần, không phụ thuộc expo để test được).
 */
import type { VisionKind } from '../api';
import type { StoredVision, StoredVisionInput } from './localLibrary';
import type { VisionResult } from './structure';

/** Nhãn bố cục cần mô tả bằng ChatGPT → loại gửi lên server. */
export const VISION_KIND: Record<string, VisionKind> = {
  image: 'figure',
  figure: 'figure',
  chart: 'chart',
  formula: 'formula',
  table: 'table',
};

/** Bản ghi lưu cho một vùng: có kết quả → described, không có → pending (giữ ảnh cắt để mô tả lại). */
export function visionEntry(
  crop: { regionIndex: number; label: string; jpegBase64: string },
  result: VisionResult | undefined,
  now: Date,
): StoredVisionInput {
  const kind = VISION_KIND[crop.label];
  if (result) {
    return {
      regionIndex: crop.regionIndex,
      label: crop.label,
      kind,
      status: 'described',
      text: result.text ?? null,
      latex: result.latex ?? null,
      spokenText: result.spokenText ?? null,
      describedAt: now.toISOString(),
      jpegBase64: null,
    };
  }
  return {
    regionIndex: crop.regionIndex,
    label: crop.label,
    kind,
    status: 'pending',
    text: null,
    latex: null,
    spokenText: null,
    describedAt: null,
    jpegBase64: crop.jpegBase64,
  };
}

/** Trang của một vùng (tài liệu cũ một trang không lưu số trang). */
export function visionPage(v: Pick<StoredVision, 'pageNumber'>): number {
  return v.pageNumber ?? 1;
}

/** Khoá duy nhất của một vùng trong tài liệu nhiều trang: "<trang>:<chỉ số vùng>". */
export function visionKey(v: Pick<StoredVision, 'pageNumber' | 'regionIndex'>): string {
  return `${visionPage(v)}:${v.regionIndex}`;
}

/**
 * Mô tả đã lưu → đầu vào `descriptions` của buildStructuredPage (vùng pending dùng mô tả tạm). `pageNumber`: chỉ lấy
 * vùng của trang đó (bỏ trống = mọi vùng, dùng cho tài liệu một trang).
 */
export function descriptionsOf(
  vision: StoredVision[] | undefined,
  pageNumber?: number,
): Record<number, VisionResult | undefined> {
  const out: Record<number, VisionResult | undefined> = {};
  for (const v of vision ?? []) {
    if (pageNumber !== undefined && visionPage(v) !== pageNumber) continue;
    if (v.status === 'described') out[v.regionIndex] = { text: v.text, latex: v.latex, spokenText: v.spokenText };
  }
  return out;
}

/** Vùng còn chờ mô tả và còn ảnh cắt để gửi lại. */
export function pendingVision(vision: StoredVision[] | undefined): StoredVision[] {
  return (vision ?? []).filter((v) => v.status === 'pending' && v.cropFile);
}

/**
 * Ghi kết quả mô tả lại vào danh sách đã lưu (sửa tại chỗ); trả các ảnh cắt không còn cần. `results` theo
 * `visionKey` (trang + vùng).
 */
export function applyVisionResults(
  vision: StoredVision[],
  results: Map<string, VisionResult>,
  now: Date,
): string[] {
  const freed: string[] = [];
  for (const v of vision) {
    const r = results.get(visionKey(v));
    if (v.status !== 'pending' || !r) continue;
    if (v.cropFile) freed.push(v.cropFile);
    Object.assign(v, {
      status: 'described',
      text: r.text ?? null,
      latex: r.latex ?? null,
      spokenText: r.spokenText ?? null,
      describedAt: now.toISOString(),
      cropFile: null,
    } satisfies Partial<StoredVision>);
  }
  return freed;
}
