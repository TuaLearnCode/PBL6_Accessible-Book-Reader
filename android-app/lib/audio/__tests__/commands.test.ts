import { describe, expect, it } from 'vitest';
import { parseAudioCommand, parseStartAnswer, pickStartAnswer } from '../commands';

describe('parseAudioCommand', () => {
  it.each(['phát', 'Bắt đầu', 'tiếp tục', 'phát đi', 'hãy bắt đầu nhé'])('phát: %s', (t) =>
    expect(parseAudioCommand(t)).toBe('play'),
  );
  it.each(['tạm dừng', 'dừng lại', 'dừng', 'ngừng'])('dừng: %s', (t) => expect(parseAudioCommand(t)).toBe('pause'));
  it.each(['Đời ngắn đừng ngủ dài', 'đừng ngủ', 'phật học tinh hoa', 'nghỉ việc đi làm giàu', ''])(
    'tên sách không phải lệnh: %s',
    (t) => expect(parseAudioCommand(t)).toBeNull(),
  );
});

describe('parseStartAnswer', () => {
  it('đồng ý / từ chối / tên sách khác', () => {
    expect(parseStartAnswer('có')).toBe('yes');
    expect(parseStartAnswer('có, bắt đầu đi')).toBe('yes');
    expect(parseStartAnswer('không')).toBe('no');
    expect(parseStartAnswer('để sau')).toBe('no');
    expect(parseStartAnswer('Không tự khinh bỉ')).toBeNull();
  });
  it('lấy cách nghe đầu tiên hiểu được', () => {
    expect(pickStartAnswer(['pháp', 'phát'])).toBe('yes');
  });
});
