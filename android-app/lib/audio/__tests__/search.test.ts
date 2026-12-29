import { describe, expect, it } from 'vitest';
import type { Book } from '../catalog';
import { cleanQuery, fold, searchBooks, searchMessage, searchSpoken } from '../search';

const book = (id: string, title: string, author: string | null = null): Book => ({ id, title, author });
const BOOKS = [
  book('demen', 'Dế Mèn phiêu lưu ký', 'Tô Hoài'),
  book('mat', 'Mắt biếc', 'Nguyễn Nhật Ánh'),
  book('kinhvan', 'Kính vạn hoa', 'Nguyễn Nhật Ánh'),
  book('beto', 'Tôi Là Bêtô'),
  book('khongtu', '100 Lời Dạy Của Khổng Tử'),
  book('nguoi', 'Đời Ngắn Đừng Ngủ Dài'),
  book('phat', 'Phật Học Tinh Hoa- Nguyễn Duy Cần', 'Nguyễn Duy Cần'),
  book('giau', 'Tôi Đã Làm Giàu Như Thế'),
];
const ids = (list: Book[]) => list.map((b) => b.id);
const find = (q: string) => ids(searchBooks(BOOKS, q));

describe('fold', () => {
  it('bỏ dấu, chữ thường, đ→d, bỏ ký tự lạ', () => {
    expect(fold('  Dế Mèn, phiêu-lưu ĐẸP!  ')).toBe('de men phieu luu dep');
  });
  it('khớp cả khi dấu dựng sẵn và dấu rời', () => {
    expect(fold('a\u0300')).toBe(fold('\u00e0'));
  });
});

describe('cleanQuery', () => {
  it.each([
    ['Tìm sách Dế Mèn', 'de men'],
    ['tìm kiếm sách của tác giả Tô Hoài', 'to hoai'],
    ['cho tôi nghe Mắt biếc', 'mat biec'],
  ])('%s', (raw, expected) => expect(cleanQuery(raw)).toBe(expected));
  it('"Phật" không bị coi là lệnh "phát"', () => {
    expect(cleanQuery('tìm Phật học')).toBe('phat hoc');
    expect(find('Phật')).toEqual(['phat']);
  });
  it('chỉ nói từ lệnh thì rỗng', () => {
    expect(cleanQuery('tìm sách')).toBe('');
    expect(cleanQuery('   ')).toBe('');
  });
});

describe('searchBooks', () => {
  it('theo tên sách, không cần dấu, không cần đủ tên', () => {
    expect(find('de men')).toEqual(['demen']);
    expect(find('Tìm sách khổng tử')).toEqual(['khongtu']);
    expect(find('làm giàu')).toEqual(['giau']);
    expect(find('đừng ngủ')).toEqual(['nguoi']);
  });
  it('theo tác giả', () => {
    expect(find('tìm tác giả Nguyễn Nhật Ánh').sort()).toEqual(['kinhvan', 'mat']);
    expect(find('duy cần')).toEqual(['phat']);
  });
  it('thừa hoặc sai vài từ vẫn tìm được', () => {
    expect(find('truyện dế mèn phiêu lưu')).toEqual(['demen']);
    expect(find('mắt biết')).toEqual(['mat']);
    expect(find('kính vạn hoa của Nguyễn Nhật Ánh')).toEqual(['kinhvan']);
  });
  it('nói liền hay tách chữ', () => {
    expect(find('bê tô')).toEqual(['beto']);
    expect(find('demen')).toEqual(['demen']);
  });
  it('khớp đầu từ, không khớp giữa từ', () => {
    expect(find('phieu')).toEqual(['demen']);
    expect(find('ieu')).toEqual([]);
  });
  it('tên sách xếp trước tác giả khi cùng từ khoá', () => {
    const list = [book('b', 'Khác', 'Ánh Dương'), book('a', 'Ánh sáng', 'X')];
    expect(ids(searchBooks(list, 'ánh'))).toEqual(['a', 'b']);
  });
  it('không thấy, câu rỗng, danh sách rỗng', () => {
    expect(find('Harry Potter')).toEqual([]);
    expect(find('tìm sách')).toEqual([]);
    expect(searchBooks([], 'de men')).toEqual([]);
  });
});

describe('searchSpoken', () => {
  it('lấy cách nghe đầu tiên có kết quả', () => {
    const r = searchSpoken(BOOKS, ['hari poter', 'dế mèn']);
    expect(ids(r.books)).toEqual(['demen']);
    expect(r.query).toBe('dế mèn');
  });
  it('không cách nghe nào có kết quả thì giữ cách nghe tốt nhất', () => {
    const r = searchSpoken(BOOKS, ['tìm sách Harry Potter', 'tìm sách hari poter']);
    expect(r).toEqual({ books: [], query: 'tìm sách Harry Potter' });
  });
});

describe('searchMessage', () => {
  it('không tìm thấy', () => {
    expect(searchMessage('Harry Potter', [])).toBe('Không tìm thấy sách nào cho "Harry Potter".');
  });
  it('chưa nói tên gì', () => {
    expect(searchMessage('tìm sách', [])).toContain('Bạn muốn tìm sách nào?');
  });
  it('một kết quả: đọc tên, tác giả và hỏi nghe', () => {
    expect(searchMessage('de men', [BOOKS[0]])).toBe(
      'Tìm thấy 1 sách: Dế Mèn phiêu lưu ký, tác giả Tô Hoài. Bạn có muốn bắt đầu nghe Dế Mèn phiêu lưu ký không? Hãy nói phát hoặc bắt đầu.',
    );
  });
  it('nhiều kết quả: số lượng, tối đa 3 tên, hỏi cuốn đầu', () => {
    const message = searchMessage('sách hay', BOOKS.slice(0, 5));
    expect(message).toContain('Tìm thấy 5 sách: Dế Mèn phiêu lưu ký; Mắt biếc; Kính vạn hoa và các sách khác.');
    expect(message).toContain('bắt đầu nghe Dế Mèn phiêu lưu ký không?');
  });
});
