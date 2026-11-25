import { describe, expect, it } from 'vitest';
import {
  assignLines,
  buildStructuredPage,
  buildTable,
  cellsFromGrid,
  cellsFromLines,
  summarizeTable,
  type Box,
  type OcrLine,
  type PageLayoutInput,
} from '../structure';

let lineNo = 0;
/** Dòng chữ kiểu Tesseract: từ chia đều theo bề ngang khung; `block`/`par` như TSV. */
function line(text: string, box: Box, block: number, par = 1, conf = 90): OcrLine {
  const parts = text.split(' ');
  const total = parts.reduce((s, w) => s + w.length, 0) + parts.length - 1;
  const unit = (box[2] - box[0]) / Math.max(1, total);
  let x = box[0];
  const words = parts.map((w) => {
    const b: Box = [x, box[1], x + w.length * unit, box[3]];
    x += (w.length + 1) * unit;
    return { text: w, conf, box: b };
  });
  lineNo += 1;
  return { block, par, line: lineNo, box, words };
}

// Trang tổng hợp giống ảnh thử: đầu trang, tiêu đề, đoạn 2 dòng, hình + chú thích, biểu đồ, bảng kẻ ô,
// công thức căn giữa, số trang, và một đoạn mà model bố cục bỏ sót.
const INPUT: PageLayoutInput = {
  width: 1000,
  height: 1400,
  regions: [
    { label: 'header', score: 0.8, box: [60, 5, 400, 40] },
    { label: 'paragraph_title', score: 0.81, box: [66, 48, 501, 91] },
    { label: 'text', score: 0.87, box: [64, 130, 697, 226] },
    { label: 'image', score: 0.73, box: [67, 254, 449, 518] },
    { label: 'chart', score: 0.65, box: [531, 254, 916, 543] },
    { label: 'figure_title', score: 0.55, box: [67, 529, 303, 548] },
    { label: 'table', score: 0.92, box: [66, 635, 912, 825] },
    { label: 'formula', score: 0.74, box: [325, 924, 687, 959] },
    { label: 'number', score: 0.6, box: [470, 1335, 530, 1365] },
  ],
  lines: [
    line('Sách giáo khoa Toán 10', [62, 10, 380, 35], 1),
    line('Bài 5. Thống kê dân số', [70, 50, 495, 88], 2),
    line('Dân số của một vùng thay đổi theo thời gian, bảng và', [70, 132, 690, 160], 3),
    line('biểu đồ dưới đây cho thấy số liệu. TP. Hà Nội đông dân.', [70, 166, 680, 194], 3),
    line('Thành phố', [150, 470, 300, 495], 4),
    line('2021 2022', [585, 525, 735, 540], 5),
    line('Hình 1. Toàn cảnh thành phố', [70, 530, 300, 546], 6),
    line('Năm Dân số', [80, 645, 600, 670], 7), // Tesseract hay gộp cả hàng bảng thành một dòng
    line('2021 120', [80, 690, 500, 715], 7),
    line('2022 170', [80, 736, 500, 761], 7),
    line('r = (P2 - P1) / P1', [330, 928, 680, 955], 8),
    line('Ghi chú cuối trang.', [70, 1200, 500, 1220], 9),
    line('12', [480, 1340, 520, 1360], 10),
  ],
  tables: [{ regionIndex: 6, grid: { rows: [635, 681, 727, 773], cols: [66, 346, 626] } }],
  descriptions: {
    3: { text: 'Ảnh chụp toàn cảnh một thành phố lúc hoàng hôn.', latex: null, spokenText: null },
    4: { text: 'Biểu đồ cột cho thấy dân số tăng dần qua các năm.', latex: null, spokenText: null },
    6: { text: 'Dân số tăng 50 nghìn người sau một năm.', latex: null, spokenText: null },
    7: { text: null, latex: 'r = \\frac{P_2 - P_1}{P_1}', spokenText: 'r bằng P hai trừ P một, tất cả chia cho P một' },
  },
};

describe('buildStructuredPage: đọc theo đúng thứ tự xuất hiện', () => {
  const page = buildStructuredPage(INPUT, 1, 'local-x-p1');

  it('đúng thứ tự và loại; bỏ đầu trang và số trang', () => {
    expect(page.elements.map((e) => [e.type, e.figure?.kind ?? null])).toEqual([
      ['title', null],
      ['paragraph', null],
      ['figure', 'image'],
      ['paragraph', null], // chú thích hình ngay dưới hình
      ['figure', 'chart'],
      ['table', null],
      ['formula', null],
      ['paragraph', null], // đoạn model bỏ sót vẫn được đọc
    ]);
    const all = page.elements.map((e) => e.text ?? '').join(' | ');
    expect(all).not.toContain('Sách giáo khoa');
    expect(all).not.toContain('| 12');
  });

  it('đoạn văn: ghép dòng và tách câu theo luật của doclayout/Scan (không cắt ở "TP.")', () => {
    const p = page.elements[1];
    expect(p.text).toBe('Dân số của một vùng thay đổi theo thời gian, bảng và biểu đồ dưới đây cho thấy số liệu. TP. Hà Nội đông dân.');
    expect(p.sentences).toEqual([
      'Dân số của một vùng thay đổi theo thời gian, bảng và biểu đồ dưới đây cho thấy số liệu.',
      'TP. Hà Nội đông dân.',
    ]);
    expect(page.elements.some((e) => e.type === 'paragraph' && e.text === 'Thành phố')).toBe(false);
  });

  it('hình và biểu đồ dùng mô tả từ server', () => {
    expect(page.elements[2].figure?.description).toBe('Ảnh chụp toàn cảnh một thành phố lúc hoàng hôn.');
    expect(page.elements[4].figure?.description).toBe('Biểu đồ cột cho thấy dân số tăng dần qua các năm.');
  });

  it('bảng: từ được đặt vào ô theo lưới kẻ dù Tesseract gộp cả hàng thành một dòng', () => {
    const table = page.elements[5].table!;
    expect(table.cells).toEqual([['Năm', 'Dân số'], ['2021', '120'], ['2022', '170']]);
    expect(table.summary).toBe('Bảng có 3 hàng, 2 cột. Tiêu đề các cột: Năm, Dân số. Dân số tăng 50 nghìn người sau một năm.');
  });

  it('công thức: LaTeX và câu đọc từ server', () => {
    expect(page.elements[6].latex).toBe('r = \\frac{P_2 - P_1}{P_1}');
    expect(page.elements[6].spokenText).toBe('r bằng P hai trừ P một, tất cả chia cho P một');
  });
});

describe('khi server không mô tả được (mất mạng, lỗi API)', () => {
  const page = buildStructuredPage({ ...INPUT, descriptions: {} }, 1, 'p');

  it('hình/biểu đồ đọc mô tả tạm kèm chữ trong hình', () => {
    expect(page.elements[2].figure?.description).toBe('Chưa có mô tả tự động. Chữ trong hình: Thành phố.');
    expect(page.elements[4].figure?.description).toBe('Chưa có mô tả tự động. Chữ trong hình: 2021 2022.');
  });
  it('bảng chỉ có tổng quan tự sinh; công thức đọc bằng luật offline', () => {
    expect(page.elements[5].table?.summary).toBe('Bảng có 3 hàng, 2 cột. Tiêu đề các cột: Năm, Dân số.');
    expect(page.elements[6].latex).toBeNull();
    expect(page.elements[6].spokenText).toBe('r bằng mở ngoặc P 2 trừ P 1 đóng ngoặc chia P 1');
  });
});

describe('lọc rác OCR như doclayout/Scan', () => {
  it('bỏ dòng có độ tin cậy thấp', () => {
    const page = buildStructuredPage(
      {
        width: 1000, height: 1400, regions: [], tables: [], descriptions: {},
        lines: [line('Đoạn thật đọc được.', [60, 100, 600, 130], 1, 1, 90), line('xX lI ~~', [60, 500, 300, 520], 2, 1, 20)],
      },
      1,
      'p',
    );
    expect(page.elements.map((e) => e.text)).toEqual(['Đoạn thật đọc được.']);
  });
});

describe('bảng', () => {
  it('assignLines theo tâm dòng', () => {
    expect(assignLines([{ box: [0, 0, 10, 10] }, { box: [50, 50, 60, 60] }], [{ box: [0, 0, 20, 20] }])).toEqual([0, -1]);
  });
  it('cellsFromGrid bỏ hàng trống của viền đôi', () => {
    const words = [
      { text: 'A', conf: 90, box: [5, 5, 15, 15] as Box },
      { text: 'B', conf: 90, box: [25, 5, 35, 15] as Box },
    ];
    expect(cellsFromGrid(words, { rows: [0, 2, 20], cols: [0, 20, 40] })).toEqual([['A', 'B']]);
  });
  it('cellsFromLines: bảng không kẻ ô, tách ô theo khoảng trống rộng, ô trống giữ đúng cột', () => {
    const row = (y: number, cells: [string, number][]): OcrLine => ({
      block: 1, par: 1, line: y, box: [0, y, 500, y + 20],
      words: cells.map(([text, x]) => ({ text, conf: 90, box: [x, y, x + text.length * 10, y + 20] as Box })),
    });
    expect(cellsFromLines([row(0, [['Tên', 0], ['Tuổi', 200], ['Lớp', 400]]), row(40, [['An', 0], ['10A', 400]])])).toEqual([
      ['Tên', 'Tuổi', 'Lớp'],
      ['An', '', '10A'],
    ]);
  });
  it('summarizeTable/buildTable giống summarize_table/build_table của server', () => {
    expect(summarizeTable([])).toBe('Bảng trống.');
    expect(summarizeTable([['A', '', 'C']])).toBe('Bảng có 1 hàng, 3 cột.');
    expect(buildTable([['A', 'B'], ['1']]).cells).toEqual([['A', 'B'], ['1', '']]);
  });
});

describe('chú thích', () => {
  const page = buildStructuredPage(
    {
      width: 1000,
      height: 1400,
      regions: [
        { label: 'image', score: 0.9, box: [60, 200, 440, 500] },
        { label: 'chart', score: 0.9, box: [540, 200, 920, 520] },
        { label: 'table_title', score: 0.6, box: [60, 600, 300, 625] },
        { label: 'table', score: 0.9, box: [60, 640, 900, 800] },
      ],
      lines: [
        line('Hình 1. Thành phố', [60, 510, 300, 530], 1), // model bỏ sót: chú thích ngay dưới hình
        line('Biểu đồ 1. Dân số', [560, 540, 800, 560], 2), // model bỏ sót: chú thích ngay dưới biểu đồ
        line('Bảng 1. Số liệu', [62, 602, 290, 622], 3),
        line('Năm', [80, 650, 140, 670], 4),
        line('Một đoạn văn sau bảng.', [60, 900, 700, 920], 5),
      ],
      tables: [{ regionIndex: 3, grid: null }],
      descriptions: {},
    },
    1,
    'p',
  );

  it('chú thích đọc liền với hình/biểu đồ/bảng (bảng: chú thích ở trên đọc trước)', () => {
    expect(page.elements.map((e) => (e.type === 'paragraph' ? e.text : `<${e.figure?.kind ?? e.type}>`))).toEqual([
      '<image>',
      'Hình 1. Thành phố',
      '<chart>',
      'Biểu đồ 1. Dân số',
      'Bảng 1. Số liệu',
      '<table>',
      'Một đoạn văn sau bảng.',
    ]);
  });
});

// Hồi quy từ trang sách thật (Biến đổi khí hậu, tr. 85): khung bố cục hẹp hơn dòng chữ, hình cột phải sát đường giữa.
describe('trang sách thật: khung bố cục hẹp, hình sát đường giữa', () => {
  const page = buildStructuredPage(
    {
      width: 1055,
      height: 1491,
      regions: [
        { label: 'doc_title', score: 0.61, box: [240, 97, 973, 143] }, // hẹp hơn dòng tiêu đề thật (80..980)
        { label: 'paragraph_title', score: 0.71, box: [40, 200, 424, 228] },
        { label: 'text', score: 0.96, box: [39, 245, 478, 409] },
        { label: 'image', score: 0.93, box: [504, 198, 1027, 484] }, // cột phải, lố đường giữa 23 px
        { label: 'figure_title', score: 0.62, box: [568, 494, 934, 513] },
      ],
      lines: [
        line('Biến đổi khí hậu và xu hướng nhiệt độ toàn cầu', [80, 100, 980, 140], 1),
        line('1. Hiện tượng biến đổi khí hậu', [45, 203, 420, 226], 2),
        line('Biến đổi khí hậu là sự thay đổi lâu dài.', [45, 250, 470, 272], 3),
        line('Hình 3.1. Trái Đất trước tác động của biến đổi khí hậu', [547, 496, 985, 512], 4),
      ],
      tables: [],
      descriptions: {},
    },
    1,
    'p',
  );

  it('từ lọt khỏi khung vẫn thuộc dòng của nó; hình cột phải đọc sau cột trái', () => {
    expect(page.elements.map((e) => (e.type === 'figure' ? '<hình>' : e.text))).toEqual([
      'Biến đổi khí hậu và xu hướng nhiệt độ toàn cầu',
      '1. Hiện tượng biến đổi khí hậu',
      'Biến đổi khí hậu là sự thay đổi lâu dài.',
      '<hình>',
      'Hình 3.1. Trái Đất trước tác động của biến đổi khí hậu',
    ]);
  });
});
