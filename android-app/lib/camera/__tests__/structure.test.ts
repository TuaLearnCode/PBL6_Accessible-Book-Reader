import { describe, expect, it } from 'vitest';
import { readMath } from '../mathReader';
import { looksLikeFormula, orderByReading, summarizeOffline } from '../structure';

// Kết quả kỳ vọng của readMath / looksLikeFormula sinh từ chính code Python của ai-service
// (math_parser.read_math, looks_like_formula) để bản chạy trên máy cho kết quả giống server.

describe('readMath (port RuleMathReader)', () => {
  const cases: Record<string, string> = {
    '\\frac{a+b}{2}': 'a cộng b phần 2',
    'x^2 + y^2 = r^2': 'x bình phương cộng y bình phương bằng r bình phương',
    '\\sqrt[3]{x}': 'căn bậc 3 của x',
    '\\sum_{i=1}^{n} i': 'tổng từ i bằng 1 đến n của i',
    '\\lim_{x \\to 0} \\frac{\\sin x}{x}': 'giới hạn khi x tiến tới 0 của sin x phần x',
    'a ≤ b': 'a nhỏ hơn hoặc bằng b',
    '3,5 × 2': '3 phẩy 5 nhân 2',
    '\\alpha + \\beta': 'anpha cộng bê ta',
    '\\vec{AB} \\perp \\vec{CD}': 'véc tơ A B vuông góc với véc tơ C D',
    '$E = mc^2$': 'E bằng m c bình phương',
  };
  for (const [expr, spoken] of Object.entries(cases)) {
    it(expr, () => expect(readMath(expr)).toBe(spoken));
  }
  it('chuỗi rỗng', () => expect(readMath('  $$ ')).toBe(''));
});

describe('looksLikeFormula', () => {
  it.each([
    ['x = -b/2a', true],
    ['Trong mặt phẳng tọa độ, đồ thị', false],
    ['∑ a_i', true],
    ['y = ax² + bx + c là một đường parabol.', true],
    ['Đáp số: x = 5', true],
  ])('%s -> %s', (text, expected) => expect(looksLikeFormula(text)).toBe(expected));
});

describe('orderByReading', () => {
  const box = (x0: number, y0: number, x1: number, y1: number) => [x0, y0, x1, y1] as [number, number, number, number];
  it('trang 2 cột: đọc hết cột trái rồi sang cột phải; khối rộng chia đoạn', () => {
    const items = [
      { id: 'tiêu đề', b: box(100, 50, 900, 100) },
      { id: 'phải 1', b: box(560, 200, 940, 300) },
      { id: 'trái 2', b: box(60, 320, 420, 420) },
      { id: 'trái 1', b: box(60, 200, 420, 300) },
      { id: 'phải 2', b: box(560, 320, 940, 420) },
      { id: 'chân', b: box(60, 700, 940, 730) },
    ];
    expect(orderByReading(items, (i) => i.b, 1000).map((i) => i.id)).toEqual(['tiêu đề', 'trái 1', 'trái 2', 'phải 1', 'phải 2', 'chân']);
  });
  it('khối căn giữa (vắt qua đường giữa) không bị coi là cột phải', () => {
    const items = [
      { id: 'đoạn', b: box(60, 100, 450, 200) },
      { id: 'công thức', b: box(330, 250, 680, 290) },
      { id: 'đoạn sau', b: box(60, 320, 450, 400) },
    ];
    expect(orderByReading(items, (i) => i.b, 1000).map((i) => i.id)).toEqual(['đoạn', 'công thức', 'đoạn sau']);
  });
});

describe('summarizeOffline', () => {
  it('lấy các câu đầu, đánh dấu công thức/bảng/hình', () => {
    const el = (type: 'paragraph' | 'formula' | 'table', text: string, i: number) => ({
      id: `e${i}`, type, readingOrder: i, text, spokenText: text, boundingBox: null, confidence: null, latex: null,
      table: type === 'table' ? { rows: 1, cols: 1, cells: [['a']], summary: 'Bảng có 1 hàng, 1 cột.' } : null,
      figure: null, geometry: null,
    });
    const page = { pageId: 'p', pageNumber: 1, status: 'completed' as const, errorMessage: null, summary: null,
      elements: [el('paragraph', 'Câu một. Câu hai.', 0), el('formula', 'x bằng 1', 1), el('table', '', 2)] };
    // Như fallback_summary của server: tách câu sau . ! ? (kể cả xuống dòng), lấy 3 câu đầu.
    expect(summarizeOffline(page)).toBe('Câu một. Câu hai. [công thức] x bằng 1\n[bảng] Bảng có 1 hàng, 1 cột.');
    expect(summarizeOffline({ ...page, elements: [] })).toBe('Trang này chưa có nội dung để tóm tắt.');
  });
});
