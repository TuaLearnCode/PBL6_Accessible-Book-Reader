import { splitLong, splitSentences } from './sentenceSplitter';
import type { ReaderElement, TableContent, TableReadMode } from './types';

const MAX_CELLS_AUTO_READ = 40;

function cellText(value: string | undefined): string {
  return value?.trim() ? value.trim() : 'trống';
}

/** Đọc bảng theo hàng, theo cột hoặc mô tả tổng quát. Hàng đầu được coi là tiêu đề nếu bảng có ≥ 2 hàng. */
export function tableUnits(table: TableContent | null, mode: TableReadMode): string[] {
  if (!table || table.cells.length === 0) return ['Bảng trống.'];
  const summary = table.summary?.trim() || `Bảng có ${table.rows} hàng, ${table.cols} cột.`;
  if (mode === 'summary') return [summary];

  const hasHeader = table.cells.length > 1;
  const headers = hasHeader ? table.cells[0] : null;
  if (mode === 'rows') {
    const body = hasHeader ? table.cells.slice(1) : table.cells;
    return body.map((row, i) => {
      const parts = row.map((cell, j) =>
        headers?.[j]?.trim() ? `${headers[j].trim()}: ${cellText(cell)}` : cellText(cell),
      );
      return `Hàng ${i + 1}. ${parts.join('. ')}.`;
    });
  }
  // columns
  const cols = Math.max(...table.cells.map((r) => r.length));
  const units: string[] = [];
  for (let j = 0; j < cols; j++) {
    const name = headers?.[j]?.trim() || `${j + 1}`;
    const values = (hasHeader ? table.cells.slice(1) : table.cells).map((r) => cellText(r[j]));
    units.push(`Cột ${name}. ${values.join(', ')}.`);
  }
  return units;
}

function figureDescription(el: ReaderElement): string | null {
  return el.figure?.description?.trim() || el.geometry?.description?.trim() || el.spokenText?.trim() || el.text?.trim() || null;
}

/** Các đoạn sẽ được đọc lần lượt cho một element (mỗi đoạn là một lần gọi TTS). */
export function elementUnits(el: ReaderElement): string[] {
  switch (el.type) {
    case 'title':
    case 'paragraph':
      // Câu tách sẵn vẫn được chia nhỏ theo độ dài tối đa của một lần đọc TTS.
      if (el.sentences?.length) return el.sentences.flatMap((s) => splitLong(s.trim())).filter(Boolean);
      return splitSentences(el.spokenText || el.text);
    case 'formula': {
      const spoken = el.spokenText?.trim() || el.text?.trim();
      return spoken ? [`Công thức. ${spoken}`] : [];
    }
    case 'table': {
      const summary = tableUnits(el.table, 'summary');
      if (!el.table) return summary;
      const cellCount = el.table.cells.reduce((n, r) => n + r.length, 0);
      return cellCount <= MAX_CELLS_AUTO_READ
        ? [...summary, ...tableUnits(el.table, 'rows')]
        : [...summary, 'Bảng lớn. Hãy chọn đọc bảng theo hàng hoặc theo cột để nghe chi tiết.'];
    }
    case 'figure':
    case 'geometry': {
      const desc = figureDescription(el);
      const prefix = el.figure?.kind === 'chart' ? 'Biểu đồ' : 'Hình';
      return desc ? [`${prefix}. ${desc}`] : [`${prefix} minh hoạ, chưa có mô tả.`];
    }
    default:
      return [];
  }
}
