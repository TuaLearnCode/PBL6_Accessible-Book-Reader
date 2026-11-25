/**
 * Dựng nội dung đọc cho một trang chụp, theo đúng thứ tự xuất hiện:
 *   bố cục (PP-DocLayout-M, hậu xử lý như doclayout/Scan) + dòng chữ Tesseract (khối/đoạn/dòng/từ)
 *   + ghép đoạn, tách câu của doclayout/Scan (compose.ts) + mô tả hình/biểu đồ/công thức/bảng từ server
 *   -> danh sách element (tiêu đề, đoạn, công thức, bảng, hình, biểu đồ) cho Reading Controller.
 * Thứ tự đọc giữa các vùng: trên → dưới, trang 2 cột đọc hết cột trái; trong một vùng chữ: thứ tự của Tesseract.
 */
import type { PageContent, ReaderElement, TableContent } from '../reader/types';
import { COMPOSE, composeDocument, filterLines, joinWords, speakable, type OcrLine, type OcrWord } from './compose';
import { readMath } from './mathReader';

export type { OcrLine, OcrWord } from './compose';

/** bbox pixel: [x0, y0, x1, y1]. */
export type Box = [number, number, number, number];

const STRONG_MATH = new Set('∑∫√≤≥≠≈∞∂±×÷²³∈∉⊂∪∩∀∃');
const FULL_WIDTH_RATIO = 0.6;
const LETTER = /\p{L}/u;

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const v = [...values].sort((a, b) => a - b);
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

/** Dòng ngắn có ký hiệu toán học mạnh hoặc dạng "x = ..." thì coi là công thức (looks_like_formula của server). */
export function looksLikeFormula(text: string): boolean {
  const t = text.trim();
  if (!t || t.length > 120) return false;
  const words = t
    .replace(/=/g, ' ')
    .split(/\s+/)
    .filter((w) => [...w].filter((c) => LETTER.test(c)).length >= 4);
  const strong = [...t].filter((c) => STRONG_MATH.has(c)).length;
  if (strong >= 1 && words.length <= 2) return true;
  return t.includes('=') && t.length <= 60 && words.length <= 1;
}

/**
 * Thứ tự đọc giữa các vùng: trên xuống dưới; trang 2 cột thì đọc hết cột trái rồi sang cột phải. Khối rộng gần
 * hết trang hoặc vắt qua đường giữa trang (tiêu đề, hình/công thức căn giữa) ngăn trang thành từng đoạn.
 */
export function orderByReading<T>(items: T[], bboxOf: (item: T) => Box, pageWidth: number): T[] {
  if (items.length === 0) return [];
  const mid = pageWidth / 2;
  const byPosition = (a: T, b: T) => bboxOf(a)[1] - bboxOf(b)[1] || bboxOf(a)[0] - bboxOf(b)[0];
  // Vắt qua giữa phải lố mỗi bên ≥ 10% bề ngang: hình cột phải bắt đầu sát đường giữa (lề cột hẹp) vẫn là cột phải.
  const margin = 0.1 * pageWidth;
  const isFull = (it: T) => {
    const [x0, , x1] = bboxOf(it);
    return x1 - x0 >= FULL_WIDTH_RATIO * pageWidth || (x0 < mid - margin && x1 > mid + margin);
  };
  const ordered: T[] = [];
  let segment: T[] = [];
  const flush = () => {
    if (segment.length === 0) return;
    const left = segment.filter((s) => (bboxOf(s)[0] + bboxOf(s)[2]) / 2 < mid);
    const right = segment.filter((s) => !left.includes(s));
    if (left.length > 0 && right.length > 0) {
      ordered.push(...[...left].sort(byPosition), ...[...right].sort(byPosition));
    } else {
      ordered.push(...[...segment].sort(byPosition));
    }
    segment = [];
  };
  for (const it of [...items].sort(byPosition)) {
    if (isFull(it)) {
      flush();
      ordered.push(it);
    } else {
      segment.push(it);
    }
  }
  flush();
  return ordered;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

// ---------------------------------------------------------------------------------------------
// Bảng
// ---------------------------------------------------------------------------------------------

export type TableGridLines = { rows: number[]; cols: number[] };

function center(box: Box): [number, number] {
  return [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
}

/**
 * Bảng có kẻ ô: đặt từng từ vào ô (hàng, cột) chứa tâm từ (một dòng Tesseract có thể vắt qua nhiều ô).
 * `words` theo thứ tự đọc của Tesseract.
 */
export function cellsFromGrid(words: OcrWord[], grid: TableGridLines): string[][] {
  const ys = [...grid.rows].sort((a, b) => a - b);
  const xs = [...grid.cols].sort((a, b) => a - b);
  const cells: string[][][] = Array.from({ length: ys.length - 1 }, () => Array.from({ length: xs.length - 1 }, () => []));
  const indexOf = (edges: number[], v: number) => {
    for (let i = 0; i < edges.length - 1; i += 1) if (v >= edges[i] && v < edges[i + 1]) return i;
    return -1;
  };
  // Giữ thứ tự đọc của Tesseract: sắp theo toạ độ y làm đảo từ trong ô (dấu thanh làm khung chữ cao thấp khác nhau).
  for (const w of words) {
    const [cx, cy] = center(w.box);
    const r = indexOf(ys, cy);
    const c = indexOf(xs, cx);
    if (r >= 0 && c >= 0) cells[r][c].push(w.text);
  }
  // Bỏ hàng hoàn toàn trống (đường kẻ đôi, viền dày).
  return cells.map((row) => row.map((ws) => joinWords(ws))).filter((row) => row.some((cell) => cell.trim()));
}

/**
 * Bảng không kẻ ô: tách mỗi dòng thành các cụm từ cách nhau rộng (> 1.5 lần chiều cao chữ) = ô; ô xếp vào cột theo
 * cụm vị trí mép trái.
 */
export function cellsFromLines(lines: OcrLine[]): string[][] {
  if (lines.length === 0) return [];
  const heights = lines.map((l) => l.box[3] - l.box[1]);
  const gapLimit = 1.5 * (median(heights) || 1);
  type Chunk = { x: number; words: string[] };
  const rows: Chunk[][] = [...lines]
    .sort((a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0])
    .map((line) => {
      const chunks: Chunk[] = [];
      let prevRight = -Infinity;
      for (const w of [...line.words].sort((a, b) => a.box[0] - b.box[0])) {
        if (chunks.length === 0 || w.box[0] - prevRight > gapLimit) chunks.push({ x: w.box[0], words: [] });
        chunks[chunks.length - 1].words.push(w.text);
        prevRight = w.box[2];
      }
      return chunks;
    });
  const anchors: number[] = [];
  for (const x of rows.flat().map((c) => c.x).sort((a, b) => a - b)) {
    if (anchors.length === 0 || x - anchors[anchors.length - 1] > gapLimit) anchors.push(x);
  }
  const nearest = (x: number) => anchors.reduce((best, a, i) => (Math.abs(a - x) < Math.abs(anchors[best] - x) ? i : best), 0);
  return rows.map((row) => {
    const cells = Array<string>(anchors.length).fill('');
    for (const chunk of row) {
      const c = nearest(chunk.x);
      const text = joinWords(chunk.words);
      cells[c] = cells[c] ? `${cells[c]} ${text}` : text;
    }
    return cells;
  });
}

/** Mô tả tổng quát tự sinh (port summarize_table của ai-service). */
export function summarizeTable(cells: string[][]): string {
  if (cells.length === 0) return 'Bảng trống.';
  const rows = cells.length;
  const cols = cells[0].length;
  const header = cells[0].filter((c) => c);
  let text = `Bảng có ${rows} hàng, ${cols} cột.`;
  if (header.length > 0 && rows > 1) text += ` Tiêu đề các cột: ${header.join(', ')}.`;
  return text;
}

/** Chuẩn hoá ô (đủ số cột, bỏ khoảng trắng) + mô tả, như build_table của ai-service. */
export function buildTable(cells: string[][], overview: string | null = null): TableContent {
  const cols = Math.max(0, ...cells.map((r) => r.length));
  const norm = cells.map((r) => [...r.map((c) => (c ?? '').trim()), ...Array<string>(cols - r.length).fill('')]);
  const rule = summarizeTable(norm);
  return { rows: norm.length, cols, cells: norm, summary: overview?.trim() ? `${rule} ${overview.trim()}` : rule };
}

// ---------------------------------------------------------------------------------------------
// Bố cục trang -> nội dung đọc theo thứ tự xuất hiện
// ---------------------------------------------------------------------------------------------

export type BlockKind = 'title' | 'paragraph' | 'formula' | 'table' | 'figure' | 'chart';

/**
 * Nhãn PP-DocLayout -> loại khối, theo đúng bảng _LABEL_MAP/_SKIP của PP-StructureV3 phía server
 * (ai-service/app/pipeline/layout/structure_v3.py). null = bỏ (đầu trang, chân trang, số trang...).
 */
const LABEL_KIND: Record<string, BlockKind | null> = {
  doc_title: 'title', paragraph_title: 'title', title: 'title',
  text: 'paragraph', content: 'paragraph', abstract: 'paragraph', reference: 'paragraph',
  reference_content: 'paragraph', footnote: 'paragraph', aside_text: 'paragraph', algorithm: 'paragraph',
  figure_title: 'paragraph', table_title: 'paragraph', chart_title: 'paragraph',
  formula: 'formula', display_formula: 'formula', inline_formula: 'formula',
  table: 'table',
  image: 'figure', figure: 'figure',
  chart: 'chart',
  header: null, footer: null, number: null, seal: null, formula_number: null, header_image: null, footer_image: null,
};

export function kindOfLabel(label: string): BlockKind | null {
  return label in LABEL_KIND ? LABEL_KIND[label] : 'paragraph';
}

function isTextKind(label: string): boolean {
  const kind = kindOfLabel(label);
  return kind === 'title' || kind === 'paragraph';
}

/** Độ tin cậy tối thiểu của chữ nằm trong hình/biểu đồ/bảng (nét vẽ, viền hay bị đọc thành ký tự lạ). */
const MIN_GRAPHIC_WORD_CONF = 60;
/** Ký tự viền, ngoặc đứng riêng trong ô bảng / hình: rác của đường kẻ. */
const BORDER_TOKEN = /^[()[\]{}|_~<>«»‹›¬“”"'`.,:;!?\-–—=+*\/\\]+$/u;

/** Từ đáng tin trong vùng đồ hoạ (hình, biểu đồ, bảng): đủ tin cậy và không phải mẩu viền. */
function graphicWords(lines: OcrLine[]): OcrWord[] {
  return lines.flatMap((l) => l.words).filter((w) => w.conf >= MIN_GRAPHIC_WORD_CONF && !BORDER_TOKEN.test(w.text));
}

/** Kết quả mô tả ảnh vùng cắt từ server (OpenAI). */
export type VisionResult = { text: string | null; latex: string | null; spokenText: string | null };

export type PageLayoutInput = {
  width: number;
  height: number;
  regions: { label: string; score: number; box: Box }[];
  /** Dòng chữ Tesseract của cả trang (khối/đoạn/dòng/từ, theo thứ tự đọc của Tesseract). */
  lines: OcrLine[];
  /** Lưới kẻ theo chỉ số vùng bảng (null = bảng không kẻ ô). */
  tables: { regionIndex: number; grid: TableGridLines | null }[];
  /** Mô tả từ server theo chỉ số vùng; thiếu = dùng mô tả dự phòng. */
  descriptions: Record<number, VisionResult | undefined>;
};

/** Một khối nội dung đã dựng xong, chờ sắp thứ tự. */
type Block = {
  kind: BlockKind;
  bbox: Box;
  confidence: number | null;
  /** Chỉ số vùng bố cục (undefined: đoạn từ dòng chữ nằm ngoài mọi vùng). */
  regionIndex?: number;
  label?: string;
  /** Dòng chữ Tesseract thuộc khối (theo thứ tự Tesseract). */
  lines: OcrLine[];
  /** Với khối chữ: nội dung và các câu đã tách (compose.ts). */
  text?: string;
  sentences?: string[];
};

const CAPTION_LABELS = new Set(['figure_title', 'table_title', 'chart_title']);
/** Chú thích dài hơn mức này thì coi là đoạn văn thường. */
const MAX_CAPTION_CHARS = 120;

/** Gán mỗi dòng vào vùng chứa tâm dòng (giao nhiều nhất); -1 nếu không thuộc vùng nào. */
export function assignLines(lines: { box: Box }[], regions: { box: Box }[]): number[] {
  return lines.map((line) => {
    const [cx, cy] = center(line.box);
    let best = -1;
    let bestArea = -1;
    regions.forEach((r, i) => {
      const [x0, y0, x1, y1] = r.box;
      if (cx < x0 || cx > x1 || cy < y0 || cy > y1) return;
      const iw = Math.max(0, Math.min(line.box[2], x1) - Math.max(line.box[0], x0));
      const ih = Math.max(0, Math.min(line.box[3], y1) - Math.max(line.box[1], y0));
      if (iw * ih > bestArea) {
        best = i;
        bestArea = iw * ih;
      }
    });
    return best;
  });
}

const wordsOf = (lines: OcrLine[]) => lines.flatMap((l) => l.words);
const textOf = (lines: OcrLine[]) => joinWords(wordsOf(lines).map((w) => w.text));

/** Đoạn văn (compose.ts) của một nhóm dòng: mỗi đoạn kèm khung và các câu. */
function paragraphsOf(lines: OcrLine[], width: number, height: number) {
  const doc = composeDocument(lines, width, height);
  return doc.paragraphs.map((p) => ({
    box: p.box as Box,
    text: p.text,
    sentences: p.sentences.map((i) => doc.sentences[i].text),
    lines: lines.filter((l) => {
      const [cx, cy] = center(l.box);
      return cx >= p.box[0] && cx <= p.box[2] && cy >= p.box[1] && cy <= p.box[3];
    }),
  }));
}

/** Mô tả dự phòng khi server không mô tả được: kèm chữ nhận dạng được trong hình. */
export function fallbackFigureDescription(lines: OcrLine[]): string {
  const labels = joinWords(
    graphicWords(filterLines(lines))
      .map((w) => w.text)
      .filter((t) => (t.match(/[\p{L}\p{N}]/gu) ?? []).length >= 2),
  );
  return labels ? `Chưa có mô tả tự động. Chữ trong hình: ${labels}.` : 'Chưa có mô tả tự động.';
}

/**
 * Dựng nội dung một trang chụp theo đúng thứ tự xuất hiện. Dòng chữ không thuộc vùng nào (model bố cục bỏ sót)
 * vẫn được ghép đoạn (theo khối/đoạn của Tesseract) và đọc ở đúng vị trí.
 */
export function buildStructuredPage(input: PageLayoutInput, pageNumber: number, pageId: string): PageContent {
  const { width, height, regions } = input;
  // Dòng có chữ thật (lọc độ tin cậy). Lọc rác đầy đủ của compose.ts (bỏ từ chỉ gồm ký hiệu) chỉ áp cho vùng chữ
  // và hình: công thức/bảng cần giữ các ký hiệu như = + × %.
  const filtered = input.lines
    .map((l) => ({ ...l, words: l.words.filter((w) => w.text.trim() && w.conf >= COMPOSE.minWordConf) }))
    .filter((l) => l.words.length > 0);
  // Gán theo TỪ rồi ghép lại thành dòng con theo vùng: Tesseract hay gộp những thứ nằm cùng hàng thành một dòng
  // (chú thích hình + nhãn trục biểu đồ bên cạnh, các ô của một hàng bảng...).
  const lines: OcrLine[] = [];
  const owner: number[] = [];
  for (const l of filtered) {
    const wordOwner = assignLines(l.words, regions);
    // Khung của model bố cục thường hẹp hơn dòng chữ thật: từ đầu/cuối dòng lọt ra ngoài mọi vùng thì nhập vào vùng
    // chữ (tiêu đề/đoạn) có nhiều từ nhất của chính dòng đó, thay vì thành một đoạn rời.
    const textOwners = [...new Set(wordOwner.filter((o) => o >= 0 && isTextKind(regions[o].label)))];
    if (textOwners.length > 0 && wordOwner.includes(-1)) {
      const main = textOwners.reduce((a, b) =>
        wordOwner.filter((o) => o === b).length > wordOwner.filter((o) => o === a).length ? b : a);
      wordOwner.forEach((o, k) => {
        if (o === -1) wordOwner[k] = main;
      });
    }
    const groups = new Map<number, OcrWord[]>();
    l.words.forEach((w, k) => groups.set(wordOwner[k], [...(groups.get(wordOwner[k]) ?? []), w]));
    for (const [region, words] of groups) {
      const box: Box = [
        Math.min(...words.map((w) => w.box[0])),
        Math.min(...words.map((w) => w.box[1])),
        Math.max(...words.map((w) => w.box[2])),
        Math.max(...words.map((w) => w.box[3])),
      ];
      lines.push({ ...l, box, words });
      owner.push(region);
    }
  }
  const linesOf = (i: number) => lines.filter((_, k) => owner[k] === i);
  const lineHeight = median(lines.map((l) => l.box[3] - l.box[1])) || 20;

  const blocks: Block[] = [];
  regions.forEach((r, i) => {
    const kind = kindOfLabel(r.label);
    if (!kind) return; // đầu/chân trang, số trang: bỏ cả chữ bên trong
    const own = linesOf(i);
    if (kind === 'title' || kind === 'paragraph') {
      // Một vùng chữ có thể gồm nhiều đoạn: ghép đoạn + tách câu theo compose.ts, giữ thứ tự của Tesseract.
      for (const p of paragraphsOf(own, width, height)) {
        blocks.push({ kind, bbox: r.box, confidence: r.score, regionIndex: i, label: r.label, lines: p.lines, text: p.text, sentences: p.sentences });
      }
      return;
    }
    blocks.push({ kind, bbox: r.box, confidence: r.score, regionIndex: i, label: r.label, lines: own });
  });
  // Dòng chữ nằm ngoài mọi vùng: đoạn theo compose.ts; đoạn một dòng chữ to hẳn là tiêu đề, dạng công thức là công thức.
  const orphans = lines.filter((_, k) => owner[k] < 0);
  for (const p of paragraphsOf(orphans, width, height)) {
    const h = median(p.lines.map((l) => l.box[3] - l.box[1]));
    const kind: BlockKind =
      p.lines.length === 1 && p.text.length <= 100 && h >= 1.3 * lineHeight ? 'title' : looksLikeFormula(p.text) ? 'formula' : 'paragraph';
    blocks.push({ kind, bbox: p.box, confidence: null, lines: p.lines, text: p.text, sentences: p.sentences });
  }

  // Số trang (chỉ gồm số, sát mép trên/dưới) mà model bố cục không nhận ra: bỏ.
  const isPageNumber = (b: Block) =>
    b.regionIndex === undefined &&
    /^[\divxlcIVXLC.\-–]{1,6}$/.test((b.text ?? '').replace(/\s+/g, '')) &&
    (b.bbox[1] > 0.92 * height || b.bbox[3] < 0.08 * height);
  const content = blocks.filter((b) => !isPageNumber(b));

  // Chú thích hình/biểu đồ/bảng đọc liền với vùng nó chú thích (ở trên thì đọc trước, ở dưới thì đọc sau).
  const owners = content.filter((b) => b.kind === 'figure' || b.kind === 'chart' || b.kind === 'table');
  const captionOwner = (b: Block): Block | null => {
    if (b.kind !== 'paragraph') return null;
    const labelled = b.label !== undefined && CAPTION_LABELS.has(b.label);
    if (!labelled && (b.regionIndex !== undefined || (b.text ?? '').length > MAX_CAPTION_CHARS)) return null;
    const maxGap = labelled ? 0.08 * height : 2 * lineHeight;
    let best: Block | null = null;
    let bestGap = Infinity;
    for (const o of owners) {
      const overlap = Math.min(b.bbox[2], o.bbox[2]) - Math.max(b.bbox[0], o.bbox[0]);
      if (overlap < 0.3 * (b.bbox[2] - b.bbox[0])) continue;
      const gap = b.bbox[1] >= o.bbox[3] ? b.bbox[1] - o.bbox[3] : o.bbox[1] >= b.bbox[3] ? o.bbox[1] - b.bbox[3] : 0;
      if (gap <= maxGap && gap < bestGap) {
        best = o;
        bestGap = gap;
      }
    }
    return best;
  };
  const before = new Map<Block, Block[]>();
  const after = new Map<Block, Block[]>();
  const captions = new Set<Block>();
  for (const b of content) {
    const o = captionOwner(b);
    if (!o) continue;
    captions.add(b);
    const target = b.bbox[3] <= o.bbox[1] + lineHeight / 2 ? before : after;
    target.set(o, [...(target.get(o) ?? []), b].sort((x, y) => x.bbox[1] - y.bbox[1]));
  }
  // Các đoạn cùng một vùng giữ nguyên thứ tự Tesseract: sắp theo vùng (khung chung), sort ổn định.
  const ordered = orderByReading(content.filter((b) => !captions.has(b)), (b) => b.bbox, width).flatMap((b) => [
    ...(before.get(b) ?? []),
    b,
    ...(after.get(b) ?? []),
  ]);

  const elements: ReaderElement[] = [];
  for (const block of ordered) {
    const order = elements.length;
    const [x0, y0, x1, y1] = block.bbox;
    const vision = block.regionIndex === undefined ? undefined : input.descriptions[block.regionIndex];
    const base: ReaderElement = {
      id: `p${pageNumber}-e${order}`,
      type: 'paragraph',
      readingOrder: order,
      text: null,
      spokenText: null,
      boundingBox: { x: clamp01(x0 / width), y: clamp01(y0 / height), w: clamp01((x1 - x0) / width), h: clamp01((y1 - y0) / height) },
      confidence: block.confidence,
      latex: null,
      table: null,
      figure: null,
      geometry: null,
    };
    switch (block.kind) {
      case 'title':
      case 'paragraph': {
        const text = block.text ?? textOf(block.lines);
        if (!text) continue;
        const sentences = (block.sentences ?? [text]).map(speakable).filter(Boolean);
        elements.push({ ...base, type: block.kind, text, spokenText: sentences.join(' '), sentences });
        break;
      }
      case 'formula': {
        const text = block.text ?? textOf(block.lines);
        const latex = vision?.latex?.trim() || null;
        const spoken = vision?.spokenText?.trim() || readMath(latex ?? text) || text;
        if (!spoken && !latex) continue;
        elements.push({ ...base, type: 'formula', text: latex ?? text, latex, spokenText: spoken || 'chưa đọc được' });
        break;
      }
      case 'table': {
        const grid = input.tables.find((t) => t.regionIndex === block.regionIndex)?.grid ?? null;
        const kept = block.lines
          .map((l) => ({ ...l, words: graphicWords([l]) }))
          .filter((l) => l.words.length > 0);
        const cells = grid ? cellsFromGrid(wordsOf(kept), grid) : cellsFromLines(kept);
        const table = buildTable(cells, vision?.text ?? null);
        elements.push({ ...base, type: 'table', text: table.summary, spokenText: table.summary, table });
        break;
      }
      case 'figure':
      case 'chart': {
        const description = vision?.text?.trim() || fallbackFigureDescription(block.lines);
        const kind = block.kind === 'chart' ? 'chart' : 'image';
        elements.push({ ...base, type: 'figure', text: description, spokenText: description, figure: { kind, description } });
        break;
      }
    }
  }
  return { pageId, pageNumber, status: 'completed', errorMessage: null, summary: null, elements };
}

/**
 * Tóm tắt offline: vài câu đầu của trang, gộp nội dung như page_text + fallback_summary của server
 * (công thức, bảng, hình được đánh dấu).
 */
export function summarizeOffline(page: PageContent, maxSentences = 3): string {
  const parts = [...page.elements]
    .sort((a, b) => a.readingOrder - b.readingOrder)
    .map((el) => {
      const spoken = el.spokenText || el.text || '';
      if (el.type === 'formula' && spoken) return `[công thức] ${spoken}`;
      if (el.type === 'table') return `[bảng] ${el.table?.summary ?? ''}`;
      if (el.type === 'figure' || el.type === 'geometry') {
        return `[hình] ${el.figure?.description ?? el.geometry?.description ?? ''}`;
      }
      return spoken;
    })
    .filter((p) => p.trim());
  const text = parts.join('\n');
  if (!text.trim()) return 'Trang này chưa có nội dung để tóm tắt.';
  const sentences = text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
  return sentences.slice(0, maxSentences).join(' ') || 'Trang này chưa có nội dung để tóm tắt.';
}
