/**
 * Kiểm tra nội dung văn bản sau khi nhận diện xong (ảnh chụp, ảnh thư viện, PDF), trước khi đọc:
 * gom các đoạn chữ của tài liệu → Backend → ai-service (TextCNN) → thông báo "an toàn" hoặc loại nội dung
 * nhận diện được (chửi thề, thù ghét, tự hại/khủng hoảng). Thuần (không phụ thuộc expo) để test được.
 */
import type { ModerationResult } from '../api';
import type { PageContent } from '../reader/types';

/** Tài liệu dài: chỉ kiểm tra tối đa số trang đầu này (mỗi trang là một lần tải nội dung). */
export const MAX_CHECK_PAGES = 30;
/** Khớp giới hạn của Backend/ai-service (200 đoạn, mỗi đoạn 20000 ký tự). */
export const BATCH_SIZE = 200;
const MAX_SEGMENT_CHARS = 20_000;

export type ModerationLabel = ModerationResult['label'];

/** Thứ tự nặng → nhẹ khi đọc thông báo. */
const CATEGORY_ORDER = ['SELF_HARM_CRISIS', 'HATE_SPEECH', 'PROFANITY_VENTING'] as const;
export type UnsafeCategory = (typeof CATEGORY_ORDER)[number];

const CATEGORY_TEXT: Record<UnsafeCategory, string> = {
  SELF_HARM_CRISIS: 'nội dung liên quan đến tự làm hại bản thân hoặc khủng hoảng tâm lý',
  HATE_SPEECH: 'ngôn từ thù ghét',
  PROFANITY_VENTING: 'ngôn từ thô tục, chửi thề',
};

export type ContentCheck = {
  checkedPages: number;
  totalPages: number;
  checkedSegments: number;
  /** Loại nội dung không an toàn tìm thấy (nặng trước) và số đoạn thuộc loại đó. */
  categories: { label: UnsafeCategory; count: number }[];
};

/** Các đoạn chữ của một trang: tiêu đề, đoạn văn, và từng hàng của bảng. Bỏ qua công thức, mô tả hình do AI sinh. */
export function segmentsOf(page: PageContent): string[] {
  const out: string[] = [];
  for (const el of page.elements) {
    if ((el.type === 'title' || el.type === 'paragraph') && el.text) out.push(el.text);
    else if (el.type === 'table' && el.table) {
      for (const row of el.table.cells) out.push(row.join(' '));
    }
  }
  return out.map((t) => t.trim().slice(0, MAX_SEGMENT_CHARS)).filter((t) => t.length > 0);
}

export type CheckDeps = {
  pageCount: number;
  getPage: (pageNumber: number) => Promise<PageContent>;
  classify: (texts: string[]) => Promise<ModerationResult[]>;
  maxPages?: number;
};

/**
 * Trả null khi không có chữ nào để kiểm tra. Trang tải lỗi hoặc chưa xử lý xong bị bỏ qua (không tính vào
 * `checkedPages`). Lỗi của `classify` được ném ra để nơi gọi quyết định (không chặn việc đọc).
 */
export async function checkDocumentContent(deps: CheckDeps): Promise<ContentCheck | null> {
  const limit = Math.min(Math.max(deps.pageCount, 0), deps.maxPages ?? MAX_CHECK_PAGES);
  const segments: string[] = [];
  let checkedPages = 0;
  for (let n = 1; n <= limit; n++) {
    try {
      const page = await deps.getPage(n);
      if (page.status !== 'completed') continue;
      checkedPages++;
      segments.push(...segmentsOf(page));
    } catch {
      // trang không tải được: bỏ qua, các trang còn lại vẫn được kiểm tra
    }
  }
  if (segments.length === 0) return null;

  const counts = new Map<UnsafeCategory, number>();
  for (let i = 0; i < segments.length; i += BATCH_SIZE) {
    const batch = segments.slice(i, i + BATCH_SIZE);
    const results = await deps.classify(batch);
    if (results.length !== batch.length) throw new Error('Kết quả kiểm tra nội dung không khớp số đoạn');
    for (const r of results) {
      if (!r.flagged) continue;
      const label = r.label as UnsafeCategory;
      if (CATEGORY_ORDER.includes(label)) counts.set(label, (counts.get(label) ?? 0) + 1);
    }
  }
  return {
    checkedPages,
    totalPages: deps.pageCount,
    checkedSegments: segments.length,
    categories: CATEGORY_ORDER.filter((l) => counts.has(l)).map((l) => ({ label: l, count: counts.get(l)! })),
  };
}

/** Thông báo trước khi đọc (`unsafe` = có loại nội dung cần cảnh báo). */
export type ContentNotice = { text: string; unsafe: boolean };

/** Câu thông báo cho người dùng (đọc thành tiếng và hiện trên màn hình). */
export function contentNotice(check: ContentCheck): string {
  const partial = check.checkedPages < check.totalPages;
  if (check.categories.length === 0) {
    return partial ? `Nội dung ${check.checkedPages} trang đầu an toàn.` : 'Nội dung an toàn.';
  }
  const kinds = check.categories.map((c) => CATEGORY_TEXT[c.label]).join('; ');
  return `Cảnh báo: nội dung có chứa ${kinds}.${partial ? ` Chỉ kiểm tra ${check.checkedPages} trang đầu.` : ''}`;
}
