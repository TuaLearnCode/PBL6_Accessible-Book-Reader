/**
 * Tìm sách nói theo tên sách, tác giả từ câu nói hoặc chữ gõ. Thuần (không phụ thuộc expo) để test.
 * Không phân biệt hoa/thường và dấu tiếng Việt vì bộ nhận dạng giọng nói hay trả chữ thiếu hoặc sai dấu.
 */
import type { Book } from './catalog';

/** Chữ thường, bỏ dấu, đ→d, mọi ký tự không phải chữ/số thành khoảng trắng. */
export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Cụm mở đầu của câu lệnh nói ("tìm sách của tác giả …"), bỏ từ đầu để còn phần cần tìm. Dài trước ngắn sau. */
const LEADING_PHRASES = [
  'tim kiem', 'tim', 'kiem', 'nghe', 'phat', 'mo', 'cho toi', 'cho minh', 'giup toi', 'giup minh',
  'cuon sach', 'quyen sach', 'sach noi', 'sach', 'audio', 'cua tac gia', 'tac gia', 'ten sach', 'cua', 'ten',
];

export function cleanQuery(raw: string): string {
  let q = fold(raw);
  // "Phật" bỏ dấu trùng với lệnh "phát": có chữ "Phật" thì không cắt.
  const phrases = /phật/i.test(raw.normalize('NFC')) ? LEADING_PHRASES.filter((p) => p !== 'phat') : LEADING_PHRASES;
  for (let changed = true; changed; ) {
    changed = false;
    for (const phrase of phrases) {
      if (q === phrase) return '';
      if (q.startsWith(`${phrase} `)) {
        q = q.slice(phrase.length + 1);
        changed = true;
      }
    }
  }
  return q;
}

/** Hai từ khác nhau tối đa 1 ký tự (thêm, bớt hoặc đổi). */
function oneEditApart(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const skipA = a.length >= b.length ? 1 : 0;
  const skipB = b.length >= a.length ? 1 : 0;
  return a.slice(i + skipA) === b.slice(i + skipB);
}

/** Độ khớp của một từ khoá với các từ trong tên: 1 đúng từ, 0.85 đầu từ, 0.6 sai 1 ký tự, 0 không khớp. */
function wordScore(words: string[], token: string): number {
  let best = 0;
  for (const word of words) {
    if (word === token) return 1;
    if (token.length >= 2 && word.startsWith(token)) best = Math.max(best, 0.85);
    else if (token.length >= 4 && oneEditApart(word, token)) best = Math.max(best, 0.6);
  }
  return best;
}

/** Nói liền hay tách chữ đều nhận ("bê tô" ↔ "Bêtô"): so sau khi bỏ khoảng trắng, bắt đầu từ đầu một từ. */
function joinedMatch(words: string[], query: string): boolean {
  const joined = query.replace(/ /g, '');
  return joined.length >= 4 && words.some((_, i) => words.slice(i).join('').startsWith(joined));
}

/** Phải khớp ít nhất chừng này phần số từ khoá. */
const MIN_COVERAGE = 0.6;
const AUTHOR_WEIGHT = 0.8;

/**
 * Tìm theo tên sách và tên tác giả, không cần đúng hết mọi từ. Sách khớp đủ mọi từ thì chỉ giữ những sách đó;
 * không có thì lấy sách khớp một phần. Trả mảng rỗng khi câu hỏi trống sau khi bỏ từ lệnh.
 */
export function searchBooks(books: Book[], raw: string): Book[] {
  const query = cleanQuery(raw);
  if (!query) return [];
  // "… của tác giả …" ở giữa câu chỉ là từ nối.
  const tokens = query.replace(/\b(cua|tac gia)\b/g, ' ').split(' ').filter(Boolean);
  if (tokens.length === 0) return [];
  const scored: { book: Book; coverage: number; score: number }[] = [];
  for (const book of books) {
    const title = fold(book.title);
    const titleWords = title.split(' ');
    const author = fold(book.author ?? '');
    const authorWords = author ? author.split(' ') : [];
    let matched = 0;
    let score = 0;
    for (const token of tokens) {
      const best = Math.max(wordScore(titleWords, token), wordScore(authorWords, token) * AUTHOR_WEIGHT);
      if (best > 0) matched += 1;
      score += best;
    }
    let coverage = matched / tokens.length;
    score /= tokens.length;
    const inTitle = joinedMatch(titleWords, query);
    if (inTitle || joinedMatch(authorWords, query)) {
      coverage = 1;
      score = Math.max(score, inTitle ? 1 : AUTHOR_WEIGHT) + (inTitle ? 1 : 0.5);
    }
    if (coverage >= MIN_COVERAGE) scored.push({ book, coverage, score });
  }
  const full = scored.filter((s) => s.coverage === 1);
  const kept = full.length > 0 ? full : scored;
  // Bỏ kết quả chỉ khớp mờ nhạt khi đã có sách khớp rõ (nói "Phật" không lôi cả tác giả "Nhật").
  const top = Math.max(0, ...kept.map((s) => s.score));
  return kept
    .filter((s) => s.score >= top * 0.5)
    .sort((a, b) => b.coverage - a.coverage || b.score - a.score || a.book.title.localeCompare(b.book.title, 'vi'))
    .map((s) => s.book);
}

export type SpokenSearch = { books: Book[]; query: string };

/**
 * Giọng nói trả về nhiều cách nghe: thử lần lượt, lấy cách nghe đầu tiên có kết quả. Không cách nào có kết
 * quả thì giữ cách nghe tốt nhất để báo "không tìm thấy". `query` rỗng nghĩa là người dùng chưa nói tên gì.
 */
export function searchSpoken(books: Book[], alternatives: string[]): SpokenSearch {
  const first = alternatives.find((a) => cleanQuery(a)) ?? alternatives[0] ?? '';
  for (const alt of alternatives) {
    const found = searchBooks(books, alt);
    if (found.length > 0) return { books: found, query: alt.trim() };
  }
  return { books: [], query: first.trim() };
}

const MAX_SPOKEN_TITLES = 3;

function describe(book: Book): string {
  return book.author ? `${book.title}, tác giả ${book.author}` : book.title;
}

/**
 * Câu nói kết quả tìm kiếm (cũng hiện trên màn hình). Có kết quả thì hỏi có muốn nghe cuốn đầu tiên không.
 */
export function searchMessage(query: string, books: Book[]): string {
  if (!cleanQuery(query)) return 'Bạn muốn tìm sách nào? Hãy nói tên sách hoặc tên tác giả.';
  if (books.length === 0) return `Không tìm thấy sách nào cho "${query}".`;
  const titles = books.slice(0, MAX_SPOKEN_TITLES).map((b) => b.title).join('; ');
  const more = books.length > MAX_SPOKEN_TITLES ? ' và các sách khác' : '';
  const found = books.length === 1 ? `Tìm thấy 1 sách: ${describe(books[0])}.` : `Tìm thấy ${books.length} sách: ${titles}${more}.`;
  return `${found} Bạn có muốn bắt đầu nghe ${books[0].title} không? Hãy nói phát hoặc bắt đầu.`;
}
