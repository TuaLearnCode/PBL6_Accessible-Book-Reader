import { describe, expect, it, vi } from 'vitest';
import type { ModerationResult } from '../../api';
import type { PageContent, ReaderElement } from '../../reader/types';
import { BATCH_SIZE, checkDocumentContent, contentNotice, segmentsOf } from '../contentCheck';

const el = (over: Partial<ReaderElement>): ReaderElement => ({
  id: 'e', type: 'paragraph', readingOrder: 0, text: null, spokenText: null, boundingBox: null,
  confidence: null, latex: null, table: null, figure: null, geometry: null, ...over,
});
const page = (n: number, elements: ReaderElement[], status: PageContent['status'] = 'completed'): PageContent => ({
  pageId: `p${n}`, pageNumber: n, status, errorMessage: null, summary: null, elements,
});
const ok = (label: ModerationResult['label'] = 'CLEAN', flagged = false): ModerationResult => ({ label, confidence: 0.9, flagged });

describe('segmentsOf', () => {
  it('lấy tiêu đề, đoạn văn và từng hàng bảng; bỏ công thức, hình, đoạn rỗng', () => {
    const p = page(1, [
      el({ type: 'title', text: ' Chương 1 ' }),
      el({ type: 'paragraph', text: 'Nội dung đoạn văn.' }),
      el({ type: 'paragraph', text: '   ' }),
      el({ type: 'formula', text: 'x^2', latex: 'x^2' }),
      el({ type: 'figure', figure: { kind: 'image', description: 'Mô tả do AI' } }),
      el({ type: 'table', table: { rows: 2, cols: 2, cells: [['a', 'b'], ['c', 'd']], summary: null } }),
    ]);
    expect(segmentsOf(p)).toEqual(['Chương 1', 'Nội dung đoạn văn.', 'a b', 'c d']);
  });
});

describe('checkDocumentContent', () => {
  it('an toàn: không đoạn nào bị gắn cờ', async () => {
    const classify = vi.fn(async (t: string[]) => t.map(() => ok()));
    const r = await checkDocumentContent({
      pageCount: 2, classify, getPage: async (n) => page(n, [el({ text: `đoạn ${n}` })]),
    });
    expect(r).toMatchObject({ checkedPages: 2, totalPages: 2, checkedSegments: 2, categories: [] });
    expect(contentNotice(r!)).toBe('Nội dung an toàn.');
  });

  it('gom loại vi phạm, nặng trước, đếm số đoạn; nhãn CLEAN hoặc chưa đủ ngưỡng không tính', async () => {
    const answers = [ok('PROFANITY_VENTING', true), ok('SELF_HARM_CRISIS', true), ok('HATE_SPEECH', false), ok('PROFANITY_VENTING', true)];
    const classify = vi.fn(async () => answers);
    const r = await checkDocumentContent({
      pageCount: 1, classify,
      getPage: async () => page(1, ['a', 'b', 'c', 'd'].map((t) => el({ text: t }))),
    });
    expect(r!.categories).toEqual([{ label: 'SELF_HARM_CRISIS', count: 1 }, { label: 'PROFANITY_VENTING', count: 2 }]);
    expect(contentNotice(r!)).toBe(
      'Cảnh báo: nội dung có chứa nội dung liên quan đến tự làm hại bản thân hoặc khủng hoảng tâm lý; ngôn từ thô tục, chửi thề.',
    );
  });

  it('chia lô theo giới hạn của server', async () => {
    const classify = vi.fn(async (t: string[]) => t.map(() => ok()));
    await checkDocumentContent({
      pageCount: 1, classify,
      getPage: async () => page(1, Array.from({ length: BATCH_SIZE + 5 }, (_, i) => el({ text: `đoạn ${i}` }))),
    });
    expect(classify.mock.calls.map((c) => c[0].length)).toEqual([BATCH_SIZE, 5]);
  });

  it('tài liệu dài chỉ kiểm tra số trang đầu và nói rõ điều đó', async () => {
    const getPage = vi.fn(async (n: number) => page(n, [el({ text: `đoạn ${n}` })]));
    const r = await checkDocumentContent({ pageCount: 100, maxPages: 3, getPage, classify: async (t) => t.map(() => ok()) });
    expect(getPage).toHaveBeenCalledTimes(3);
    expect(contentNotice(r!)).toBe('Nội dung 3 trang đầu an toàn.');
    const bad = await checkDocumentContent({
      pageCount: 100, maxPages: 3, getPage, classify: async (t) => t.map(() => ok('HATE_SPEECH', true)),
    });
    expect(contentNotice(bad!)).toBe('Cảnh báo: nội dung có chứa ngôn từ thù ghét. Chỉ kiểm tra 3 trang đầu.');
  });

  it('bỏ qua trang lỗi hoặc chưa xong; không có chữ thì trả null và không gọi server', async () => {
    const classify = vi.fn(async (t: string[]) => t.map(() => ok()));
    const r = await checkDocumentContent({
      pageCount: 3, classify,
      getPage: async (n) => {
        if (n === 1) throw new Error('mạng');
        if (n === 2) return page(2, [el({ text: 'x' })], 'failed');
        return page(3, [el({ text: 'đoạn ba' })]);
      },
    });
    expect(r).toMatchObject({ checkedPages: 1, totalPages: 3, checkedSegments: 1 });
    const none = await checkDocumentContent({ pageCount: 1, classify, getPage: async () => page(1, [el({ type: 'formula', text: 'x' })]) });
    expect(none).toBeNull();
    expect(classify).toHaveBeenCalledTimes(1);
  });

  it('lỗi của server được ném ra; kết quả sai số lượng bị từ chối', async () => {
    const getPage = async () => page(1, [el({ text: 'a' }), el({ text: 'b' })]);
    await expect(checkDocumentContent({ pageCount: 1, getPage, classify: async () => { throw new Error('503'); } })).rejects.toThrow('503');
    await expect(checkDocumentContent({ pageCount: 1, getPage, classify: async () => [ok()] })).rejects.toThrow();
  });
});
