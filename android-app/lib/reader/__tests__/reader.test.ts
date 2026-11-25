import { describe, expect, it } from 'vitest';
import { elementUnits, tableUnits } from '../elementSpeech';
import { ReadingController, type ReaderDeps, type TtsEngine } from '../ReadingController';
import { splitSentences } from '../sentenceSplitter';
import type { PageContent, ReaderElement } from '../types';
import { applyCommand, parseNumber, parseVoiceCommand } from '../voiceCommands';

function el(partial: Partial<ReaderElement> & Pick<ReaderElement, 'id' | 'type' | 'readingOrder'>): ReaderElement {
  return {
    text: null, spokenText: null, boundingBox: null, confidence: null,
    latex: null, table: null, figure: null, geometry: null, ...partial,
  };
}

function page(n: number, elements: ReaderElement[], status: PageContent['status'] = 'completed'): PageContent {
  return { pageId: `p${n}`, pageNumber: n, status, errorMessage: status === 'failed' ? 'lỗi OCR' : null, summary: null, elements };
}

class FakeTts implements TtsEngine {
  spoken: string[] = [];
  rates: number[] = [];
  stops = 0;
  private done: (() => void) | null = null;
  speak(text: string, opts: { rate: number; onDone: () => void }) {
    this.spoken.push(text);
    this.rates.push(opts.rate);
    this.done = opts.onDone;
  }
  stop() {
    this.stops++;
    this.done = null;
  }
  /** Kết thúc câu đang đọc. */
  finish() {
    const cb = this.done;
    this.done = null;
    cb?.();
  }
}

const flush = () => new Promise((r) => setTimeout(r, 0));

function setup(pages: PageContent[], extra: Partial<ReaderDeps> = {}) {
  const tts = new FakeTts();
  const positions: unknown[] = [];
  const controller = new ReadingController(
    {
      tts,
      loadPage: async (n) => pages[n - 1],
      onPosition: (p) => positions.push(p),
      ...extra,
    },
    pages.length,
  );
  return { tts, controller, positions };
}

describe('splitSentences', () => {
  it('tách câu nhưng giữ số thập phân', () => {
    expect(splitSentences('Giá trị là 3.5 mét. Câu hai! Câu ba?')).toEqual(['Giá trị là 3.5 mét.', 'Câu hai!', 'Câu ba?']);
  });
  it('chia nhỏ câu quá dài', () => {
    const long = Array.from({ length: 60 }, () => 'từ').join(' ');
    const parts = splitSentences(long, 50);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((p) => p.length <= 50)).toBe(true);
  });
  it('rỗng', () => expect(splitSentences('  ')).toEqual([]));
});

describe('elementUnits / tableUnits', () => {
  const table = { rows: 3, cols: 2, cells: [['Tên', 'Tuổi'], ['An', '20'], ['Bình', '']], summary: 'Bảng có 3 hàng, 2 cột.' };
  it('đọc bảng theo hàng có tiêu đề cột', () => {
    expect(tableUnits(table, 'rows')).toEqual(['Hàng 1. Tên: An. Tuổi: 20.', 'Hàng 2. Tên: Bình. Tuổi: trống.']);
  });
  it('đọc bảng theo cột', () => {
    expect(tableUnits(table, 'columns')).toEqual(['Cột Tên. An, Bình.', 'Cột Tuổi. 20, trống.']);
  });
  it('bảng nhỏ đọc tóm tắt rồi các hàng; bảng lớn chỉ tóm tắt và gợi ý', () => {
    expect(elementUnits(el({ id: 't', type: 'table', readingOrder: 0, table })).length).toBe(3);
    const big = { rows: 30, cols: 2, cells: Array.from({ length: 30 }, () => ['a', 'b']), summary: 'Bảng lớn.' };
    const units = elementUnits(el({ id: 'b', type: 'table', readingOrder: 0, table: big }));
    expect(units).toHaveLength(2);
    expect(units[1]).toContain('theo hàng');
  });
  it('công thức đọc spokenText; hình đọc mô tả', () => {
    expect(elementUnits(el({ id: 'f', type: 'formula', readingOrder: 0, spokenText: 'a phần b' }))).toEqual(['Công thức. a phần b']);
    expect(elementUnits(el({ id: 'g', type: 'figure', readingOrder: 0, figure: { kind: 'chart', description: 'Biểu đồ cột' } }))).toEqual(['Biểu đồ. Biểu đồ cột']);
  });
});

describe('ReadingController', () => {
  const p1 = page(1, [
    el({ id: 'b', type: 'paragraph', readingOrder: 1, text: 'Câu một. Câu hai.' }),
    el({ id: 'a', type: 'title', readingOrder: 0, text: 'Tiêu đề' }),
    el({ id: 'f', type: 'formula', readingOrder: 2, spokenText: 'x bình phương', latex: 'x^2' }),
  ]);
  const p2 = page(2, [el({ id: 'c', type: 'paragraph', readingOrder: 0, text: 'Trang hai.' })]);

  it('đọc đúng readingOrder, từng câu, rồi sang trang sau và kết thúc', async () => {
    const { controller, tts, positions } = setup([p1, p2]);
    await controller.start();
    const read: string[] = [];
    for (let i = 0; i < 20 && controller.getState().status !== 'finished'; i++) {
      read.push(tts.spoken[tts.spoken.length - 1]);
      tts.finish();
      await flush();
    }
    expect(tts.spoken.slice(0, 6)).toEqual([
      'Tiêu đề', 'Câu một.', 'Câu hai.', 'Công thức. x bình phương', 'Đang đọc trang 2. Trang hai.', 'Đã đọc hết tài liệu.',
    ]);
    expect(controller.getState().status).toBe('finished');
    expect(positions[0]).toEqual({ pageNumber: 1, elementId: 'a', sentenceIndex: 0 });
  });

  it('tạm dừng và đọc lại câu hiện tại khi tiếp tục', async () => {
    const { controller, tts } = setup([p1]);
    await controller.start();
    controller.pause();
    expect(controller.getState().status).toBe('paused');
    tts.finish(); // callback cũ bị huỷ
    expect(tts.spoken).toEqual(['Tiêu đề']);
    controller.play();
    expect(tts.spoken).toEqual(['Tiêu đề', 'Tiêu đề']);
  });

  it('điều hướng câu/đoạn/trang', async () => {
    const { controller, tts } = setup([p1, p2]);
    await controller.start();
    controller.nextElement(); // -> Câu một
    expect(tts.spoken.at(-1)).toBe('Câu một.');
    controller.nextSentence();
    expect(tts.spoken.at(-1)).toBe('Câu hai.');
    controller.prevSentence();
    expect(tts.spoken.at(-1)).toBe('Câu một.');
    await controller.nextPage();
    expect(tts.spoken.at(-1)).toBe('Đang đọc trang 2. Trang hai.');
    await controller.prevPage();
    expect(tts.spoken.at(-1)).toBe('Đang đọc trang 1. Tiêu đề');
    controller.prevElement(); // đầu trang 1 → đọc lại phần tử đầu
    expect(tts.spoken.at(-1)).toBe('Tiêu đề');
  });

  it('báo khi đã ở trang cuối/đầu', async () => {
    const { controller, tts } = setup([p1]);
    await controller.start();
    await controller.nextPage();
    expect(tts.spoken.at(-1)).toBe('Đây là trang cuối của tài liệu.');
    await controller.prevPage();
    expect(tts.spoken.at(-1)).toBe('Đây là trang đầu của tài liệu.');
  });

  it('đọc công thức theo yêu cầu: chỉ lọc element type=formula rồi dừng', async () => {
    const { controller, tts } = setup([p1]);
    await controller.start();
    controller.readFormula();
    expect(tts.spoken.at(-1)).toBe('Trang 1 có 1 công thức.');
    tts.finish();
    expect(tts.spoken.at(-1)).toBe('Công thức 1. x bình phương');
    tts.finish();
    expect(controller.getState().status).toBe('paused');
    expect(controller.getState().current?.id).toBe('f');
  });

  it('lọc nhiều công thức, bỏ qua tiêu đề/đoạn văn', async () => {
    const multi = page(1, [
      el({ id: 't', type: 'title', readingOrder: 0, text: 'Tiêu đề' }),
      el({ id: 'f1', type: 'formula', readingOrder: 1, spokenText: 'a cộng b' }),
      el({ id: 'p', type: 'paragraph', readingOrder: 2, text: 'Văn bản.' }),
      el({ id: 'f2', type: 'formula', readingOrder: 3, spokenText: 'c trừ d' }),
    ]);
    const { controller, tts } = setup([multi]);
    await controller.start();
    controller.readFormula();
    const heard: string[] = [tts.spoken.at(-1)!];
    for (let i = 0; i < 2; i++) { tts.finish(); heard.push(tts.spoken.at(-1)!); }
    expect(heard).toEqual(['Trang 1 có 2 công thức.', 'Công thức 1. a cộng b', 'Công thức 2. c trừ d']);
  });

  it('đọc lại câu hiện tại và đọc lại block', async () => {
    const { controller, tts } = setup([p1]);
    await controller.start();
    controller.nextElement(); // Câu một
    controller.nextSentence(); // Câu hai
    controller.repeatSentence();
    expect(tts.spoken.at(-1)).toBe('Câu hai.');
    controller.repeatElement();
    expect(tts.spoken.at(-1)).toBe('Câu một.');
  });

  it('thông báo khi không có hình/bảng', async () => {
    const { controller, tts } = setup([p1]);
    await controller.start();
    controller.describeFigure();
    expect(tts.spoken.at(-1)).toBe('Trang này không có hình.');
    controller.readTable('rows');
    expect(tts.spoken.at(-1)).toBe('Trang này không có bảng.');
  });

  it('tóm tắt trang', async () => {
    const { controller, tts } = setup([p1], { summarize: async () => 'Trang nói về x.' });
    await controller.start();
    await controller.summarizePage();
    expect(tts.spoken.at(-1)).toBe('Tóm tắt trang 1.');
    tts.finish();
    expect(tts.spoken.at(-1)).toBe('Trang nói về x.');
  });

  it('trang lỗi được thông báo rồi tự sang trang sau', async () => {
    const { controller, tts } = setup([page(1, [], 'failed'), p2]);
    await controller.start();
    expect(tts.spoken[0]).toBe('Trang 1 không đọc được: lỗi OCR');
    tts.finish();
    await flush();
    expect(tts.spoken[1]).toBe('Đang đọc trang 2. Trang hai.');
  });

  it('khôi phục vị trí đọc và giới hạn sentenceIndex', async () => {
    const { controller, tts } = setup([p1]);
    await controller.start({ pageNumber: 1, elementId: 'b', sentenceIndex: 1 });
    expect(tts.spoken[0]).toBe('Câu hai.');
    const again = setup([p1]);
    await again.controller.start({ pageNumber: 1, elementId: 'b', sentenceIndex: 99 });
    expect(again.tts.spoken[0]).toBe('Câu hai.');
  });

  it('đổi tốc độ áp dụng ngay và bị giới hạn', async () => {
    const { controller, tts } = setup([p1]);
    await controller.start();
    controller.faster();
    expect(tts.rates.at(-1)).toBe(1.25);
    controller.setRate(99);
    expect(controller.getState().rate).toBe(2.5);
    controller.setRate(0);
    expect(controller.getState().rate).toBe(0.5);
  });

  it('bỏ qua callback sau khi dispose', async () => {
    const { controller, tts } = setup([p1]);
    await controller.start();
    controller.dispose();
    tts.finish();
    expect(tts.spoken).toEqual(['Tiêu đề']);
  });

  it('lỗi tải trang chuyển sang trạng thái error', async () => {
    const tts = new FakeTts();
    const controller = new ReadingController({ tts, loadPage: async () => { throw new Error('mất mạng'); } }, 1);
    await controller.start();
    expect(controller.getState()).toMatchObject({ status: 'error', message: 'mất mạng' });
  });
});

describe('voice commands', () => {
  it.each([
    ['Tiếp tục', { type: 'play' }],
    ['đọc tiếp', { type: 'play' }],
    ['Tạm dừng', { type: 'pause' }],
    ['dừng lại', { type: 'pause' }],
    ['đọc lại', { type: 'repeat' }],
    ['đọc lại câu', { type: 'repeatSentence' }],
    ['nhắc lại câu này', { type: 'repeatSentence' }],
    ['câu tiếp theo', { type: 'nextSentence' }],
    ['câu trước', { type: 'prevSentence' }],
    ['đoạn tiếp', { type: 'nextElement' }],
    ['trang sau', { type: 'nextPage' }],
    ['trang trước', { type: 'prevPage' }],
    ['chuyển đến trang 5', { type: 'goToPage', page: 5 }],
    ['đến trang mười hai', { type: 'goToPage', page: 12 }],
    ['đến trang hai mươi mốt', { type: 'goToPage', page: 21 }],
    ['đọc công thức', { type: 'readFormula' }],
    ['mô tả hình', { type: 'describeFigure' }],
    ['đọc bảng theo hàng', { type: 'readTable', mode: 'rows' }],
    ['đọc bảng theo cột', { type: 'readTable', mode: 'columns' }],
    ['mô tả bảng', { type: 'readTable', mode: 'summary' }],
    ['tóm tắt trang', { type: 'summarize' }],
    ['nhanh hơn', { type: 'faster' }],
    ['chậm hơn', { type: 'slower' }],
  ])('"%s"', (text, expected) => {
    expect(parseVoiceCommand(text)).toEqual(expected);
  });

  it('không hiểu thì trả null', () => {
    expect(parseVoiceCommand('hôm nay trời đẹp')).toBeNull();
    expect(parseVoiceCommand('')).toBeNull();
  });

  it('parseNumber', () => {
    expect(parseNumber('muoi')).toBe(10);
    expect(parseNumber('muoi lam')).toBe(15);
    expect(parseNumber('hai muoi')).toBe(20);
    expect(parseNumber('abc')).toBeNull();
  });

  it('applyCommand gọi đúng hành động trên controller', async () => {
    const { controller, tts } = setup([page(1, [el({ id: 'a', type: 'paragraph', readingOrder: 0, text: 'Một. Hai.' })])]);
    await controller.start();
    applyCommand(controller, { type: 'nextSentence' });
    expect(tts.spoken.at(-1)).toBe('Hai.');
    applyCommand(controller, { type: 'pause' });
    expect(controller.getState().status).toBe('paused');
  });
});
