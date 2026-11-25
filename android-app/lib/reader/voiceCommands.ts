import type { ReadingController } from './ReadingController';
import type { TableReadMode } from './types';

export type ReaderCommand =
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'repeat' }
  | { type: 'repeatSentence' }
  | { type: 'nextSentence' }
  | { type: 'prevSentence' }
  | { type: 'nextElement' }
  | { type: 'prevElement' }
  | { type: 'nextPage' }
  | { type: 'prevPage' }
  | { type: 'goToPage'; page: number }
  | { type: 'goToElement'; index: number }
  | { type: 'goToSentence'; index: number }
  | { type: 'help' }
  | { type: 'goHome' }
  | { type: 'readFormula' }
  | { type: 'describeFigure' }
  | { type: 'readTable'; mode: TableReadMode }
  | { type: 'summarize' }
  | { type: 'faster' }
  | { type: 'slower' };

/** Bỏ dấu, chữ thường, chỉ giữ chữ-số để so khớp lệnh tiếng Việt ổn định. */
export function normalizeCommand(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const UNITS: Record<string, number> = {
  mot: 1, hai: 2, ba: 3, bon: 4, tu: 4, nam: 5, lam: 5, sau: 6, bay: 7, tam: 8, chin: 9,
};

/** Đọc số trang từ chữ số hoặc số tiếng Việt đến 99 (không dấu, đã chuẩn hoá). */
export function parseNumber(words: string): number | null {
  const text = words.trim();
  if (/^\d+$/.test(text)) return Number(text);
  const tokens = text.split(' ').filter(Boolean);
  if (tokens.length === 0) return null;
  if (tokens.length === 1) {
    if (tokens[0] === 'muoi') return 10;
    return UNITS[tokens[0]] ?? null;
  }
  if (tokens[0] === 'muoi' && tokens.length === 2) {
    const unit = UNITS[tokens[1]];
    return unit ? 10 + unit : null;
  }
  if (tokens[1] === 'muoi' && UNITS[tokens[0]] && tokens.length <= 3) {
    const tens = UNITS[tokens[0]] * 10;
    if (tokens.length === 2) return tens;
    const unit = tokens[2] === 'mot' ? 1 : UNITS[tokens[2]];
    return unit ? tens + unit : null;
  }
  return null;
}

/** Chuyển câu lệnh (gõ hoặc nhận dạng giọng nói) thành lệnh điều khiển; null nếu không hiểu. */
export function parseVoiceCommand(input: string): ReaderCommand | null {
  const t = normalizeCommand(input);
  if (!t) return null;
  const has = (re: RegExp) => re.test(t);

  // "Về trang chủ" phải xét trước các lệnh có chữ "trang".
  if (has(/\b(ve trang chu|trang chu|man hinh chinh|thoat)\b/)) return { type: 'goHome' };
  if (has(/\b(trang (sau|tiep|ke|moi)|qua trang|sang trang)\b/)) return { type: 'nextPage' };
  if (has(/\b(trang (truoc|lui)|lui trang|ve trang truoc)\b/)) return { type: 'prevPage' };
  // "Đọc lại tại (vị trí)": trang / đoạn / câu số N. Tiền tố: đến, tới, sang, tại, từ, ở, mở.
  const at = (unit: string) => t.match(new RegExp(`\\b(?:den|toi|sang|tai|tu|o|mo)\\s+${unit}\\s+([a-z0-9 ]+)$`));
  const goPage = at('trang');
  if (goPage) {
    const page = parseNumber(goPage[1]);
    if (page && page >= 1) return { type: 'goToPage', page };
  }
  const goElement = at('(?:doan|muc)');
  if (goElement) {
    const index = parseNumber(goElement[1]);
    if (index && index >= 1) return { type: 'goToElement', index };
  }
  const goSentence = at('cau');
  if (goSentence) {
    const index = parseNumber(goSentence[1]);
    if (index && index >= 1) return { type: 'goToSentence', index };
  }
  if (has(/\btu dau trang\b/)) return { type: 'goToElement', index: 1 };
  if (has(/\b(tu dau|tu the dau)\b/)) return { type: 'goToPage', page: 1 };
  if (has(/\b(tro giup|huong dan|co nhung lenh nao|lenh gi)\b/)) return { type: 'help' };
  if (has(/\bbang\b/)) {
    if (has(/\bhang\b/)) return { type: 'readTable', mode: 'rows' };
    if (has(/\bcot\b/)) return { type: 'readTable', mode: 'columns' };
    return { type: 'readTable', mode: 'summary' };
  }
  if (has(/\btom tat\b/)) return { type: 'summarize' };
  if (has(/\bcong thuc\b/)) return { type: 'readFormula' };
  if (has(/\b(hinh|bieu do|mo ta anh|doc anh)\b/)) return { type: 'describeFigure' };
  if (has(/\bcau (sau|tiep|ke)\b/)) return { type: 'nextSentence' };
  if (has(/\bcau (truoc|lui)\b/)) return { type: 'prevSentence' };
  if (has(/\b(doan|muc) (sau|tiep|ke)\b/)) return { type: 'nextElement' };
  if (has(/\b(doan|muc) (truoc|lui)\b/)) return { type: 'prevElement' };
  if (has(/\b(doc lai|nhac lai|lap lai) cau\b/)) return { type: 'repeatSentence' };
  if (has(/\b(doc lai|nhac lai|lap lai)\b/)) return { type: 'repeat' };
  if (has(/\b(nhanh hon|nhanh len|toc do cao)\b/)) return { type: 'faster' };
  if (has(/\b(cham hon|cham lai|cham xuong)\b/)) return { type: 'slower' };
  if (has(/\b(tam dung|dung|ngung|nghi)\b/)) return { type: 'pause' };
  if (has(/\b(tiep tuc|doc tiep|doc di|bat dau|phat)\b/) || t === 'doc') return { type: 'play' };
  return null;
}

/** Thực thi lệnh trên controller. Trả false nếu lệnh không áp dụng được. */
export function applyCommand(controller: ReadingController, command: ReaderCommand): void {
  switch (command.type) {
    case 'play': return controller.play();
    case 'pause': return controller.pause();
    case 'repeat': return controller.repeatElement();
    case 'repeatSentence': return controller.repeatSentence();
    case 'nextSentence': return controller.nextSentence();
    case 'prevSentence': return controller.prevSentence();
    case 'nextElement': return controller.nextElement();
    case 'prevElement': return controller.prevElement();
    case 'nextPage': void controller.nextPage(); return;
    case 'prevPage': void controller.prevPage(); return;
    case 'goToPage': void controller.goToPage(command.page); return;
    case 'goToElement': return controller.goToElement(command.index);
    case 'goToSentence': return controller.goToSentence(command.index);
    case 'help': return; // do tầng giao diện đọc hướng dẫn (cần tạm dừng đọc trước)
    case 'goHome': return; // do tầng giao diện chuyển màn hình
    case 'readFormula': return controller.readFormula();
    case 'describeFigure': return controller.describeFigure();
    case 'readTable': return controller.readTable(command.mode);
    case 'summarize': void controller.summarizePage(); return;
    case 'faster': return controller.faster();
    case 'slower': return controller.slower();
  }
}

/**
 * SpeechRecognizer trả về nhiều cách nghe; chọn cách đầu tiên (độ tin cậy cao nhất) mà hiểu được thành lệnh.
 */
export function pickCommand(alternatives: string[]): { command: ReaderCommand; text: string } | null {
  for (const text of alternatives) {
    const command = parseVoiceCommand(text);
    if (command) return { command, text };
  }
  return null;
}

export type Confirmation = 'yes' | 'no';

/**
 * Trả lời câu hỏi "bạn có muốn bắt đầu đọc không?": 'yes' (bắt đầu, có, đồng ý, đọc…), 'no' (không,
 * chưa, để sau…) hoặc null nếu không rõ. Xét "không" trước vì "không đọc" cũng chứa chữ "đọc".
 */
export function parseConfirmation(input: string): Confirmation | null {
  const t = normalizeCommand(input);
  if (!t) return null;
  if (/\b(khong|chua|de sau|thoi|huy)\b/.test(t)) return 'no';
  if (/\b(bat dau|dong y|co|ok|oke|okay|doc|duoc|tiep tuc|san sang|phat)\b/.test(t)) return 'yes';
  return null;
}

/** Chọn câu trả lời rõ ràng đầu tiên trong các cách nghe của SpeechRecognizer. */
export function pickConfirmation(alternatives: string[]): Confirmation | null {
  for (const text of alternatives) {
    const answer = parseConfirmation(text);
    if (answer) return answer;
  }
  return null;
}
