/**
 * Lệnh giọng nói của tab Audio. So khớp CẢ CÂU: tên sách như "Đời ngắn đừng ngủ dài" bỏ dấu có chữ "dung"
 * (giống "dừng") nên không được khớp chuỗi con.
 */
import { normalizeCommand } from '../reader/voiceCommands';

export type AudioCommand = 'play' | 'pause';
export type StartAnswer = 'yes' | 'no';

const PLAY = ['phat', 'bat dau', 'tiep tuc', 'nghe tiep', 'phat tiep', 'bat dau nghe', 'bat dau phat', 'phat sach', 'mo sach'];
const PAUSE = ['tam dung', 'dung', 'dung lai', 'ngung', 'ngung lai', 'tam ngung', 'nghi', 'dung phat', 'dung doc'];
const YES = [...PLAY, 'co', 'dong y', 'ok', 'oke', 'okay', 'duoc', 'nghe'];
const NO = ['khong', 'khong nghe', 'khong phat', 'chua', 'thoi', 'huy', 'de sau'];

/** Bỏ từ đệm đầu/cuối câu ("hãy phát đi", "có, bắt đầu nhé"). */
function core(input: string): string {
  return normalizeCommand(input)
    .replace(/^(?:(?:hay|xin|vang|da|co) )+/, '')
    .replace(/(?: (?:di|nhe|nha|a|sach|giup toi|cho toi))+$/, '');
}

export function parseAudioCommand(input: string): AudioCommand | null {
  const t = core(input);
  if (PLAY.includes(t)) return 'play';
  return PAUSE.includes(t) ? 'pause' : null;
}

/** Trả lời câu hỏi "bạn có muốn bắt đầu nghe không?". */
export function parseStartAnswer(input: string): StartAnswer | null {
  const t = core(input);
  if (NO.includes(t)) return 'no';
  return YES.includes(t) ? 'yes' : null;
}

function first<T>(alternatives: string[], parse: (text: string) => T | null): T | null {
  for (const text of alternatives) {
    const value = parse(text);
    if (value) return value;
  }
  return null;
}

export const pickAudioCommand = (alternatives: string[]) => first(alternatives, parseAudioCommand);
export const pickStartAnswer = (alternatives: string[]) => first(alternatives, parseStartAnswer);
