/** Tách văn bản thành các câu ngắn để TTS đọc từng câu (expo-speech giới hạn độ dài một lần đọc). */
const MAX_SENTENCE_CHARS = 200;

export function splitLong(sentence: string, maxLen: number = MAX_SENTENCE_CHARS): string[] {
  if (sentence.length <= maxLen) return [sentence];
  const out: string[] = [];
  let rest = sentence;
  while (rest.length > maxLen) {
    // Ưu tiên ngắt ở dấu phẩy gần cuối giới hạn, sau đó tới khoảng trắng.
    let cut = rest.lastIndexOf(',', maxLen);
    if (cut < maxLen / 2) cut = rest.lastIndexOf(' ', maxLen);
    if (cut <= 0) cut = maxLen;
    out.push(rest.slice(0, cut + 1).trim());
    rest = rest.slice(cut + 1).trim();
  }
  if (rest) out.push(rest);
  return out;
}

export function splitSentences(text: string | null | undefined, maxLen = MAX_SENTENCE_CHARS): string[] {
  const clean = (text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  // Chỉ ngắt sau dấu câu có khoảng trắng đi sau để không cắt số thập phân như 3.5.
  return clean
    .split(/(?<=[.!?…;])\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .flatMap((s) => splitLong(s, maxLen));
}
