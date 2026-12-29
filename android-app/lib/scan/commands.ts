import { normalizeCommand } from '../reader/voiceCommands';

/** Trả lời câu hỏi sau mỗi lần chụp: lật trang chụp tiếp, hay dừng chụp và bắt đầu phân tích. */
export type NextOrAnalyze = 'next' | 'analyze';

/**
 * Hiểu câu trả lời cho "Lật trang tiếp, hay bắt đầu phân tích?" (đã bỏ dấu). Xét "phân tích" và lời từ chối trước:
 * "không lật nữa" có chữ "lật", "đọc tiếp đi" có chữ "tiếp" nhưng đều là muốn dừng chụp.
 */
export function parseNextOrAnalyze(input: string): NextOrAnalyze | null {
  const t = normalizeCommand(input);
  if (!t) return null;
  if (/\b(phan tich|bat dau|xong|du roi|doc|dung|khong|thoi|het)\b/.test(t)) return 'analyze';
  if (/\b(tiep|lat|trang sau|trang moi|chup|them|co|ok|oke|okay|dong y)\b/.test(t)) return 'next';
  return null;
}

/** Chọn câu trả lời rõ ràng đầu tiên trong các cách nghe của SpeechRecognizer. */
export function pickNextOrAnalyze(alternatives: string[]): NextOrAnalyze | null {
  for (const text of alternatives) {
    const answer = parseNextOrAnalyze(text);
    if (answer) return answer;
  }
  return null;
}
