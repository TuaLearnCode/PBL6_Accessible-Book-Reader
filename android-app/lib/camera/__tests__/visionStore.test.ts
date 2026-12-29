import { describe, expect, it } from 'vitest';
import type { StoredVision } from '../localLibrary';
import { buildStructuredPage, type PageLayoutInput } from '../structure';
import { applyVisionResults, descriptionsOf, pendingVision, visionEntry, visionKey } from '../visionStore';

const NOW = new Date('2026-11-25T08:00:00.000Z');
const crop = (regionIndex: number, label: string) => ({ regionIndex, label, jpegBase64: 'AAAA' });

describe('visionEntry', () => {
  it('lưu mô tả ChatGPT, không giữ ảnh cắt', () => {
    const e = visionEntry(crop(4, 'image'), { text: 'Quả địa cầu.', latex: null, spokenText: null }, NOW);
    expect(e).toEqual({
      regionIndex: 4,
      label: 'image',
      kind: 'figure',
      status: 'described',
      text: 'Quả địa cầu.',
      latex: null,
      spokenText: null,
      describedAt: '2026-11-25T08:00:00.000Z',
      jpegBase64: null,
    });
  });

  it('lỗi mô tả → pending, giữ ảnh cắt để mô tả lại', () => {
    const e = visionEntry(crop(2, 'table'), undefined, NOW);
    expect(e).toMatchObject({ kind: 'table', status: 'pending', text: null, describedAt: null, jpegBase64: 'AAAA' });
  });
});

const stored = (over: Partial<StoredVision>): StoredVision => ({
  regionIndex: 0,
  label: 'image',
  kind: 'figure',
  status: 'pending',
  text: null,
  latex: null,
  spokenText: null,
  describedAt: null,
  cropFile: 'crop-0.jpg',
  ...over,
});

describe('descriptionsOf / pendingVision / applyVisionResults', () => {
  it('chỉ vùng đã mô tả thành descriptions; pending còn ảnh cắt mới gửi lại', () => {
    const vision = [
      stored({ regionIndex: 1, status: 'described', text: 'Biểu đồ đường.', cropFile: null, kind: 'chart', label: 'chart' }),
      stored({ regionIndex: 2 }),
      stored({ regionIndex: 3, cropFile: null }),
    ];
    expect(descriptionsOf(vision)).toEqual({ 1: { text: 'Biểu đồ đường.', latex: null, spokenText: null } });
    expect(pendingVision(vision).map((v) => v.regionIndex)).toEqual([2]);
    expect(descriptionsOf(undefined)).toEqual({});
  });

  it('ghi kết quả mô tả lại, trả ảnh cắt cần xoá, không đụng vùng đã mô tả', () => {
    const vision = [
      stored({ regionIndex: 1, status: 'described', text: 'Cũ', cropFile: null }),
      stored({ regionIndex: 2, cropFile: 'crop-2.jpg', kind: 'formula', label: 'formula' }),
      stored({ regionIndex: 5, cropFile: 'crop-5.jpg' }),
    ];
    const freed = applyVisionResults(
      vision,
      new Map([
        ['1:1', { text: 'Mới', latex: null, spokenText: null }],
        ['1:2', { text: null, latex: 'x^2', spokenText: 'x bình phương' }],
      ]),
      NOW,
    );
    expect(freed).toEqual(['crop-2.jpg']);
    expect(vision[0].text).toBe('Cũ');
    expect(vision[1]).toMatchObject({ status: 'described', latex: 'x^2', spokenText: 'x bình phương', cropFile: null });
    expect(vision[2].status).toBe('pending');
  });
});

describe('tài liệu nhiều trang', () => {
  it('khoá theo trang + vùng; tài liệu cũ không lưu số trang coi là trang 1', () => {
    expect(visionKey(stored({ regionIndex: 3 }))).toBe('1:3');
    expect(visionKey(stored({ pageNumber: 2, regionIndex: 3 }))).toBe('2:3');
  });

  it('cùng chỉ số vùng ở hai trang không lẫn nhau', () => {
    const vision = [
      stored({ pageNumber: 1, regionIndex: 0, status: 'described', text: 'Hình trang 1', cropFile: null }),
      stored({ pageNumber: 2, regionIndex: 0, cropFile: 'crop-2-0.jpg' }),
    ];
    expect(descriptionsOf(vision, 1)).toEqual({ 0: { text: 'Hình trang 1', latex: null, spokenText: null } });
    expect(descriptionsOf(vision, 2)).toEqual({});
    const freed = applyVisionResults(vision, new Map([['2:0', { text: 'Hình trang 2', latex: null, spokenText: null }]]), NOW);
    expect(freed).toEqual(['crop-2-0.jpg']);
    expect(vision[0].text).toBe('Hình trang 1');
    expect(descriptionsOf(vision, 2)).toEqual({ 0: { text: 'Hình trang 2', latex: null, spokenText: null } });
  });
});

describe('dựng lại trang từ phân tích đã lưu', () => {
  const word = (text: string, box: [number, number, number, number]) => ({ text, conf: 95, box });
  const analysis: Omit<PageLayoutInput, 'descriptions'> = {
    width: 1000,
    height: 1000,
    regions: [
      { label: 'text', score: 0.9, box: [50, 50, 950, 120] },
      { label: 'image', score: 0.9, box: [100, 200, 900, 700] },
    ],
    lines: [
      { block: 0, par: 0, line: 0, box: [50, 60, 600, 100], words: [word('Trái', [50, 60, 150, 100]), word('Đất', [160, 60, 260, 100])] },
    ],
    tables: [],
  };

  it('mô tả tạm khi pending, mô tả ChatGPT sau khi mô tả lại', () => {
    const vision = [stored({ regionIndex: 1, cropFile: 'crop-1.jpg' })];
    const before = buildStructuredPage({ ...analysis, descriptions: descriptionsOf(vision) }, 1, 'p');
    const figBefore = before.elements.find((e) => e.type === 'figure');
    expect(figBefore?.figure?.description).not.toContain('Quả địa cầu');

    applyVisionResults(vision, new Map([['1:1', { text: 'Quả địa cầu giữa hai cảnh.', latex: null, spokenText: null }]]), NOW);
    const after = buildStructuredPage({ ...analysis, descriptions: descriptionsOf(vision) }, 1, 'p');
    expect(after.elements.find((e) => e.type === 'figure')?.figure?.description).toBe('Quả địa cầu giữa hai cảnh.');
    expect(after.elements.map((e) => e.id)).toEqual(before.elements.map((e) => e.id));
  });
});
