import { describe, expect, it } from 'vitest';
import { ReadingController, type ReaderDeps, type TtsEngine } from '../../reader/ReadingController';
import type { PageContent, ReaderElement } from '../../reader/types';
import { parseVoiceCommand, pickCommand } from '../../reader/voiceCommands';
import { messageFor } from '../../scan/voiceGuide';
import { HELP_TEXT, MSG, speechErrorMessage } from '../messages';
import { createRecognizer, RECOGNITION_LANG, type SpeechModule } from '../recognizer';

function el(partial: Partial<ReaderElement> & Pick<ReaderElement, 'id' | 'type' | 'readingOrder'>): ReaderElement {
  return { text: null, spokenText: null, boundingBox: null, confidence: null, latex: null, table: null, figure: null, geometry: null, ...partial };
}

class FakeTts implements TtsEngine {
  spoken: string[] = [];
  private done: (() => void) | null = null;
  speak(text: string, opts: { onDone: () => void }) {
    this.spoken.push(text);
    this.done = opts.onDone;
  }
  stop() {
    this.done = null;
  }
  finish() {
    const cb = this.done;
    this.done = null;
    cb?.();
  }
}

const page: PageContent = {
  pageId: 'p1', pageNumber: 5, status: 'completed', errorMessage: null, summary: null,
  elements: [
    el({ id: 'a', type: 'paragraph', readingOrder: 0, text: 'Một. Hai. Ba.' }),
    el({ id: 'b', type: 'paragraph', readingOrder: 1, text: 'Bốn.' }),
    el({ id: 'c', type: 'paragraph', readingOrder: 2, text: 'Năm.' }),
  ],
};

function setup(extra: Partial<ReaderDeps> = {}) {
  const tts = new FakeTts();
  const notes: string[] = [];
  const controller = new ReadingController(
    { tts, loadPage: async () => page, notify: (t) => notes.push(t), ...extra },
    5,
  );
  return { tts, notes, controller };
}

describe('các lệnh chính của phân hệ giọng nói', () => {
  it.each([
    ['Bắt đầu đọc', { type: 'play' }],
    ['Đọc tiếp', { type: 'play' }],
    ['Dừng', { type: 'pause' }],
    ['Đọc đoạn trước', { type: 'prevElement' }],
    ['Đọc trang tiếp theo', { type: 'nextPage' }],
    ['Đọc công thức', { type: 'readFormula' }],
    ['Mô tả hình', { type: 'describeFigure' }],
    ['Đọc lại tại trang 5', { type: 'goToPage', page: 5 }],
    ['đọc lại tại trang năm', { type: 'goToPage', page: 5 }],
    ['Đọc từ trang 12', { type: 'goToPage', page: 12 }],
    ['đọc lại tại đoạn 3', { type: 'goToElement', index: 3 }],
    ['đọc lại tại câu hai', { type: 'goToSentence', index: 2 }],
    ['đọc lại từ đầu trang', { type: 'goToElement', index: 1 }],
    ['đọc lại từ đầu', { type: 'goToPage', page: 1 }],
    ['trợ giúp', { type: 'help' }],
    ['có những lệnh nào', { type: 'help' }],
  ])('"%s"', (text, expected) => {
    expect(parseVoiceCommand(text)).toEqual(expected);
  });

  it('"đọc lại" không kèm vị trí vẫn là đọc lại block', () => {
    expect(parseVoiceCommand('đọc lại')).toEqual({ type: 'repeat' });
  });

  it('pickCommand chọn cách nghe đầu tiên hiểu được', () => {
    expect(pickCommand(['xin chào các bạn', 'trang sau', 'dừng'])).toEqual({ command: { type: 'nextPage' }, text: 'trang sau' });
    expect(pickCommand(['abc', 'xyz'])).toBeNull();
    expect(pickCommand([])).toBeNull();
  });
});

describe('Reading Controller: vị trí và phản hồi bằng giọng nói', () => {
  it('đọc lại tại đoạn / câu số N và báo khi vượt phạm vi', async () => {
    const { controller, tts } = setup();
    await controller.start();
    controller.goToElement(3);
    expect(tts.spoken.at(-1)).toBe('Năm.');
    controller.goToElement(1);
    controller.goToSentence(3);
    expect(tts.spoken.at(-1)).toBe('Ba.');
    controller.goToElement(9);
    expect(tts.spoken.at(-1)).toBe('Trang này có 3 đoạn.');
    controller.goToElement(1);
    controller.goToSentence(9);
    expect(tts.spoken.at(-1)).toBe('Đoạn này có 3 câu.');
  });

  it('bắt đầu đọc báo "Đang đọc trang N" kèm lời dẫn "Đã hoàn thành xử lý"', async () => {
    const { controller, tts } = setup();
    await controller.start({ pageNumber: 5 }, { announcePage: true, intro: MSG.processed });
    expect(tts.spoken[0]).toBe('Đã hoàn thành xử lý. Đang đọc trang 5. Một.');
  });

  it('chuyển trang cũng báo trang đang đọc', async () => {
    const { controller, tts } = setup();
    await controller.start();
    await controller.goToPage(3);
    expect(tts.spoken.at(-1)).toBe('Đang đọc trang 3. Một.');
  });

  it('tạm dừng báo "Đã tạm dừng", trừ khi pause im lặng', async () => {
    const { controller, notes } = setup();
    await controller.start();
    controller.pause();
    expect(notes).toEqual([MSG.paused]);
    controller.play();
    controller.pause(true);
    expect(notes).toEqual([MSG.paused]);
    controller.pause(); // đã dừng sẵn: không báo lại
    expect(notes).toEqual([MSG.paused]);
  });
});

describe('phản hồi bằng âm thanh của camera', () => {
  it('đúng cách nói trong yêu cầu', () => {
    expect(messageFor({ state: 'NO_PAGE' })).toContain('Không phát hiện trang sách.');
    expect(messageFor({ state: 'OFF_CENTER', direction: 'right' })).toBe('Di chuyển điện thoại sang phải');
  });
});

describe('thông báo hệ thống', () => {
  it('có đủ các câu trạng thái quan trọng', () => {
    expect(MSG.analyzing).toBe('Đang phân tích tài liệu.');
    expect(MSG.processed).toBe('Đã hoàn thành xử lý.');
    expect(HELP_TEXT).toContain('đọc công thức');
  });

  it('ánh xạ lỗi của SpeechRecognizer', () => {
    expect(speechErrorMessage('aborted')).toBeNull();
    expect(speechErrorMessage('no-speech')).toBe(MSG.noSpeech);
    expect(speechErrorMessage('not-allowed')).toBe(MSG.micDenied);
    expect(speechErrorMessage('network')).toBe(MSG.recognitionNetwork);
    expect(speechErrorMessage('busy')).toBe(MSG.recognitionBusy);
    expect(speechErrorMessage('lạ')).toBe(MSG.recognitionFailed);
  });
});

describe('createRecognizer', () => {
  function fakeModule() {
    const handlers = new Map<string, (payload: any) => void>();
    const perm = { granted: true, canAskAgain: true };
    const calls: unknown[] = [];
    let removed = 0;
    const module: SpeechModule = {
      isRecognitionAvailable: () => true,
      getPermissionsAsync: async () => perm,
      requestPermissionsAsync: async () => ({ granted: true }),
      start: (options) => calls.push(options),
      stop: () => undefined,
      abort: () => calls.push('abort'),
      addListener: (event, listener) => {
        handlers.set(event, listener);
        return { remove: () => { removed++; } };
      },
    };
    return { module, handlers, calls, perm, removed: () => removed };
  }

  it('trả null khi thiếu native module (bản build cũ)', () => {
    expect(createRecognizer(null)).toBeNull();
  });

  it('nhận dạng tiếng Việt, chỉ lấy kết quả cuối, dọn listener khi kết thúc', async () => {
    const f = fakeModule();
    const recognizer = createRecognizer(f.module)!;
    expect(recognizer.available()).toBe(true);
    expect(await recognizer.requestPermission()).toBe(true);
    expect(await recognizer.permissionStatus()).toBe('granted');
    Object.assign(f.perm, { granted: false, canAskAgain: true });
    expect(await recognizer.permissionStatus()).toBe('ask');
    Object.assign(f.perm, { granted: false, canAskAgain: false });
    expect(await recognizer.permissionStatus()).toBe('blocked');

    const results: string[][] = [];
    let ended = false;
    recognizer.start({ onResult: (a) => results.push(a), onError: () => undefined, onEnd: () => { ended = true; } });
    expect(f.calls[0]).toMatchObject({ lang: RECOGNITION_LANG, interimResults: false, continuous: false });

    f.handlers.get('result')!({ isFinal: false, results: [{ transcript: 'tran' }] });
    f.handlers.get('result')!({ isFinal: true, results: [{ transcript: 'trang sau' }, { transcript: ' ' }, { transcript: 'trang xau' }] });
    expect(results).toEqual([['trang sau', 'trang xau']]);

    f.handlers.get('end')!(null);
    expect(ended).toBe(true);
    expect(f.removed()).toBe(3);
  });

  it('chuyển lỗi lên trên và stop() huỷ phiên đang nghe', () => {
    const f = fakeModule();
    const recognizer = createRecognizer(f.module)!;
    const errors: string[] = [];
    recognizer.start({ onResult: () => undefined, onError: (c) => errors.push(c), onEnd: () => undefined });
    f.handlers.get('error')!({ error: 'no-speech', message: '' });
    expect(errors).toEqual(['no-speech']);
    recognizer.stop();
    expect(f.calls).toContain('abort');
  });

  it('quyền micro bị từ chối hoặc ném lỗi đều trả false', async () => {
    const f = fakeModule();
    f.module.requestPermissionsAsync = async () => { throw new Error('x'); };
    expect(await createRecognizer(f.module)!.requestPermission()).toBe(false);
  });
});
