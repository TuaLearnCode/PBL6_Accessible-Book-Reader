import { describe, expect, it } from 'vitest';
import { parseConfirmation, parseVoiceCommand, pickConfirmation, type ReaderCommand } from '../voiceCommands';

// Mỗi nút trên màn đọc phải có lệnh nói tương ứng: nói đúng nhãn nút là chạy đúng chức năng.
describe('lệnh nói cho từng nút trên màn đọc', () => {
  const buttons: [string, ReaderCommand][] = [
    ['Tạm dừng', { type: 'pause' }],
    ['Tiếp tục đọc', { type: 'play' }],
    ['Đọc lại từ đầu', { type: 'goToPage', page: 1 }],
    ['Câu trước', { type: 'prevSentence' }],
    ['Câu sau', { type: 'nextSentence' }],
    ['Đoạn trước', { type: 'prevElement' }],
    ['Đoạn sau', { type: 'nextElement' }],
    ['Trang trước', { type: 'prevPage' }],
    ['Trang sau', { type: 'nextPage' }],
    ['Đọc lại câu', { type: 'repeatSentence' }],
    ['Đọc lại đoạn', { type: 'repeat' }],
    ['Đọc công thức', { type: 'readFormula' }],
    ['Mô tả hình', { type: 'describeFigure' }],
    ['Bảng theo hàng', { type: 'readTable', mode: 'rows' }],
    ['Bảng theo cột', { type: 'readTable', mode: 'columns' }],
    ['Mô tả tổng quát bảng', { type: 'readTable', mode: 'summary' }],
    ['Tóm tắt trang', { type: 'summarize' }],
    ['Chậm hơn', { type: 'slower' }],
    ['Nhanh hơn', { type: 'faster' }],
    ['Về trang chủ', { type: 'goHome' }],
  ];
  it.each(buttons)('"%s"', (label, expected) => expect(parseVoiceCommand(label)).toEqual(expected));
});

describe('cách nói khác hay gặp', () => {
  it.each<[string, ReaderCommand]>([
    ['đọc trang kế tiếp', { type: 'nextPage' }],
    ['qua trang', { type: 'nextPage' }],
    ['lùi trang', { type: 'prevPage' }],
    ['câu kế', { type: 'nextSentence' }],
    ['đoạn kế tiếp', { type: 'nextElement' }],
    ['đọc hình ảnh', { type: 'describeFigure' }],
    ['mô tả ảnh', { type: 'describeFigure' }],
    ['dừng lại', { type: 'pause' }],
    ['bắt đầu đọc', { type: 'play' }],
    ['thoát', { type: 'goHome' }],
    ['đến trang năm', { type: 'goToPage', page: 5 }],
  ])('"%s"', (text, expected) => expect(parseVoiceCommand(text)).toEqual(expected));

  it('"về trang chủ" không bị hiểu nhầm thành lệnh chuyển trang', () => {
    expect(parseVoiceCommand('quay về trang chủ')).toEqual({ type: 'goHome' });
  });
});

describe('parseConfirmation (câu hỏi bắt đầu đọc)', () => {
  it.each(['bắt đầu', 'Bắt đầu đọc', 'có', 'đồng ý', 'đọc đi', 'ok', 'tiếp tục'])('"%s" -> yes', (t) =>
    expect(parseConfirmation(t)).toBe('yes'));
  it.each(['không', 'không đọc', 'chưa', 'để sau'])('"%s" -> no', (t) => expect(parseConfirmation(t)).toBe('no'));
  it.each(['', 'hôm nay trời đẹp'])('"%s" -> null', (t) => expect(parseConfirmation(t)).toBeNull());
  it('chọn cách nghe rõ ràng đầu tiên', () => {
    expect(pickConfirmation(['bác sĩ', 'bắt đầu'])).toBe('yes');
    expect(pickConfirmation(['xin chào'])).toBeNull();
  });
});
