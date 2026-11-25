import { MSG, readingPage } from '../voice/messages';
import { elementUnits, tableUnits } from './elementSpeech';
import type { ElementType, PageContent, ReaderElement, TableReadMode } from './types';

/** Bộ đọc (TTS) được tiêm vào để controller test được mà không cần expo-speech. */
export type TtsEngine = {
  speak(text: string, opts: { rate: number; onDone: () => void; onError: (error: unknown) => void }): void;
  stop(): void;
};

export type ReaderStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'finished' | 'error';

export type ReaderPosition = { pageNumber: number; elementId: string | null; sentenceIndex: number };

export type ReaderState = {
  status: ReaderStatus;
  pageNumber: number;
  pageCount: number;
  elementIndex: number;
  elementCount: number;
  sentenceIndex: number;
  rate: number;
  current: ReaderElement | null;
  message: string | null;
};

export type ReaderDeps = {
  tts: TtsEngine;
  loadPage: (pageNumber: number) => Promise<PageContent>;
  summarize?: (pageNumber: number) => Promise<string>;
  onPosition?: (position: ReaderPosition) => void;
  onChange?: (state: ReaderState) => void;
  /** Thông báo bằng giọng nói không đổi vị trí đọc (vd. "Đã tạm dừng"). */
  notify?: (text: string) => void;
};

export const MIN_RATE = 0.5;
export const MAX_RATE = 2.5;
const RATE_STEP = 0.25;

export function clampRate(rate: number): number {
  if (!Number.isFinite(rate)) return 1;
  return Math.min(MAX_RATE, Math.max(MIN_RATE, rate));
}

/**
 * Reading Controller: điều khiển đọc trên Structured Document theo từng trang → element → câu.
 * Mọi lệnh điều hướng (câu/đoạn/trang) đều ngắt câu đang đọc và đọc tiếp từ vị trí mới.
 */
export class ReadingController {
  private readonly deps: ReaderDeps;
  private readonly pageCount: number;
  private rate: number;
  private status: ReaderStatus = 'idle';
  private message: string | null = null;
  private pageNumber = 1;
  private page: PageContent | null = null;
  private elements: ReaderElement[] = [];
  private elementIndex = 0;
  private sentenceIndex = 0;
  private announce: string | null = null;
  /** Tăng mỗi lần ngắt/chuyển; callback TTS cũ có token lệch sẽ bị bỏ qua. */
  private token = 0;
  private disposed = false;

  constructor(deps: ReaderDeps, pageCount: number, rate = 1) {
    this.deps = deps;
    this.pageCount = Math.max(1, pageCount);
    this.rate = clampRate(rate);
  }

  getState(): ReaderState {
    return {
      status: this.status,
      pageNumber: this.pageNumber,
      pageCount: this.pageCount,
      elementIndex: this.elementIndex,
      elementCount: this.elements.length,
      sentenceIndex: this.sentenceIndex,
      rate: this.rate,
      current: this.elements[this.elementIndex] ?? null,
      message: this.message,
    };
  }

  // ---------- vòng đời ----------

  /**
   * Bắt đầu đọc. `announcePage` đọc "Đang đọc trang N." trước câu đầu; `intro` là lời dẫn
   * đứng trước đó (vd. "Đã hoàn thành xử lý.").
   */
  async start(
    position?: { pageNumber?: number; elementId?: string | null; sentenceIndex?: number },
    options?: { announcePage?: boolean; intro?: string },
  ): Promise<void> {
    const ok = await this.openPage(position?.pageNumber ?? 1, 'first');
    if (!ok) return;
    if (options?.announcePage || options?.intro) {
      const parts = [options.intro, options.announcePage ? readingPage(this.pageNumber) : undefined, this.announce];
      this.announce = parts.filter(Boolean).join(' ');
    }
    if (position?.elementId) {
      const index = this.elements.findIndex((e) => e.id === position.elementId);
      if (index >= 0) {
        this.elementIndex = index;
        const units = elementUnits(this.elements[index]).length;
        this.sentenceIndex = Math.min(Math.max(0, position.sentenceIndex ?? 0), Math.max(0, units - 1));
      }
    }
    this.play();
  }

  dispose(): void {
    this.disposed = true;
    this.token++;
    this.deps.tts.stop();
  }

  // ---------- phát / tạm dừng ----------

  play(): void {
    if (this.disposed || !this.page) return;
    this.message = null;
    this.status = 'playing';
    this.step();
  }

  /** `silent`: không đọc "Đã tạm dừng" (dùng khi sắp phát một thông báo khác, vd. mở micro). */
  pause(silent = false): void {
    if (this.disposed) return;
    this.token++;
    this.deps.tts.stop();
    // 'loading' cũng chuyển sang paused vì token++ ở trên đã huỷ lần tải trang đang chờ.
    const wasActive = this.status === 'playing' || this.status === 'loading';
    if (wasActive) this.status = 'paused';
    this.emit();
    if (wasActive && !silent) this.deps.notify?.(MSG.paused);
  }

  togglePlay(): void {
    if (this.status === 'playing') this.pause();
    else this.play();
  }

  // ---------- điều hướng ----------

  nextSentence(): void {
    const units = this.currentUnits();
    if (this.sentenceIndex + 1 < units.length) this.sentenceIndex++;
    else return this.nextElement();
    this.play();
  }

  prevSentence(): void {
    if (this.sentenceIndex > 0) {
      this.sentenceIndex--;
      return this.play();
    }
    this.prevElement();
  }

  nextElement(): void {
    if (this.elementIndex + 1 < this.elements.length) {
      this.elementIndex++;
      this.sentenceIndex = 0;
      return this.play();
    }
    void this.goToPage(this.pageNumber + 1, 'first');
  }

  prevElement(): void {
    if (this.elementIndex > 0) {
      this.elementIndex--;
      this.sentenceIndex = 0;
      return this.play();
    }
    if (this.pageNumber > 1) void this.goToPage(this.pageNumber - 1, 'last');
    else this.repeatElement();
  }

  nextPage(): Promise<void> {
    return this.goToPage(this.pageNumber + 1, 'first');
  }

  prevPage(): Promise<void> {
    return this.goToPage(this.pageNumber - 1, 'first');
  }

  async goToPage(pageNumber: number, at: 'first' | 'last' = 'first'): Promise<void> {
    if (pageNumber > this.pageCount) {
      this.sayOnce('Đây là trang cuối của tài liệu.');
      return;
    }
    if (pageNumber < 1) {
      this.sayOnce('Đây là trang đầu của tài liệu.');
      return;
    }
    if (await this.openPage(pageNumber, at)) {
      // Giữ lại ghi chú "không đọc được/không có nội dung" do openPage đặt cho trang rỗng.
      this.announce = this.announce ? `${readingPage(pageNumber)} ${this.announce}` : readingPage(pageNumber);
      this.play();
    }
  }

  /** Đọc lại cả block (element) hiện tại từ câu đầu. */
  repeatElement(): void {
    this.sentenceIndex = 0;
    this.play();
  }

  /** "Đọc lại tại đoạn số N" (đếm từ 1 trong trang hiện tại). */
  goToElement(index: number): void {
    if (index < 1 || index > this.elements.length) {
      return this.sayOnce(`Trang này có ${this.elements.length} đoạn.`);
    }
    this.elementIndex = index - 1;
    this.sentenceIndex = 0;
    this.play();
  }

  /** "Đọc lại tại câu số N" (đếm từ 1 trong đoạn hiện tại). */
  goToSentence(index: number): void {
    const count = this.currentUnits().length;
    if (index < 1 || index > count) return this.sayOnce(`Đoạn này có ${count} câu.`);
    this.sentenceIndex = index - 1;
    this.play();
  }

  /** Đọc lại đúng câu đang đọc. */
  repeatSentence(): void {
    this.play();
  }

  // ---------- đọc theo yêu cầu ----------

  /** Lọc theo loại: chỉ đọc các element có type = formula trên trang hiện tại, theo readingOrder. */
  readFormula(): void {
    this.readFiltered(
      ['formula'],
      'Trang này không có công thức.',
      (n) => `Trang ${this.pageNumber} có ${n} công thức.`,
      (el, k) => [`Công thức ${k}. ${el.spokenText?.trim() || el.text?.trim() || 'không đọc được'}`],
    );
  }

  /** Lọc theo loại: chỉ đọc mô tả các element hình/biểu đồ/hình học trên trang hiện tại. */
  describeFigure(): void {
    this.readFiltered(
      ['figure', 'geometry'],
      'Trang này không có hình.',
      (n) => `Trang ${this.pageNumber} có ${n} hình.`,
      (el) => elementUnits(el),
    );
  }

  readTable(mode: TableReadMode): void {
    this.readNearest(['table'], 'Trang này không có bảng.', (el) => tableUnits(el.table, mode));
  }

  async summarizePage(): Promise<void> {
    if (!this.deps.summarize) return this.sayOnce('Chưa hỗ trợ tóm tắt trang.');
    const token = ++this.token;
    this.deps.tts.stop();
    this.status = 'loading';
    this.message = 'Đang tóm tắt trang…';
    this.emit();
    try {
      const summary = await this.deps.summarize(this.pageNumber);
      if (token !== this.token || this.disposed) return;
      this.speakSequence([`Tóm tắt trang ${this.pageNumber}.`, summary]);
    } catch (error) {
      if (token !== this.token || this.disposed) return;
      this.sayOnce('Không tóm tắt được trang này.');
      this.message = error instanceof Error ? error.message : null;
    }
  }

  // ---------- tốc độ ----------

  setRate(rate: number): void {
    this.rate = clampRate(rate);
    if (this.status === 'playing') this.step();
    else this.emit();
  }

  faster(): void {
    this.setRate(this.rate + RATE_STEP);
  }

  slower(): void {
    this.setRate(this.rate - RATE_STEP);
  }

  // ---------- nội bộ ----------

  private currentUnits(): string[] {
    const el = this.elements[this.elementIndex];
    return el ? elementUnits(el) : [];
  }

  private emit(): void {
    if (!this.disposed) this.deps.onChange?.(this.getState());
  }

  private async openPage(pageNumber: number, at: 'first' | 'last'): Promise<boolean> {
    const token = ++this.token;
    this.deps.tts.stop();
    this.status = 'loading';
    this.message = null;
    this.emit();
    try {
      const page = await this.deps.loadPage(pageNumber);
      if (token !== this.token || this.disposed) return false;
      const readable = page.status === 'completed' ? [...page.elements].sort((a, b) => a.readingOrder - b.readingOrder) : [];
      this.page = page;
      this.pageNumber = pageNumber;
      this.elements = readable;
      this.elementIndex = at === 'first' ? 0 : Math.max(0, readable.length - 1);
      this.sentenceIndex = 0;
      this.announce = null;
      if (readable.length === 0) {
        this.announce =
          page.status === 'completed'
            ? `Trang ${pageNumber} không có nội dung.`
            : `Trang ${pageNumber} không đọc được${page.errorMessage ? `: ${page.errorMessage}` : '.'}`;
      }
      return true;
    } catch (error) {
      if (token !== this.token || this.disposed) return false;
      this.status = 'error';
      this.message = error instanceof Error ? error.message : 'Không tải được trang';
      this.emit();
      return false;
    }
  }

  /** Đọc một đơn vị rồi tự chuyển sang đơn vị kế tiếp (vòng đọc chính). */
  private step(): void {
    if (this.disposed || !this.page) return;
    const element = this.elements[this.elementIndex];
    if (!element) {
      const note = this.announce;
      this.announce = null;
      if (note) return this.say(note, () => this.advancePageAuto());
      return this.advancePageAuto();
    }
    const units = elementUnits(element);
    if (this.sentenceIndex >= units.length) {
      this.elementIndex++;
      this.sentenceIndex = 0;
      return this.step();
    }
    const text = this.announce ? `${this.announce} ${units[this.sentenceIndex]}` : units[this.sentenceIndex];
    this.announce = null;
    this.status = 'playing';
    this.emit();
    this.deps.onPosition?.({
      pageNumber: this.pageNumber,
      elementId: element.id,
      sentenceIndex: this.sentenceIndex,
    });
    this.say(text, () => {
      this.sentenceIndex++;
      this.step();
    });
  }

  private advancePageAuto(): void {
    if (this.pageNumber >= this.pageCount) {
      this.status = 'finished';
      this.emit();
      this.say('Đã đọc hết tài liệu.', () => this.emit());
      return;
    }
    void this.goToPage(this.pageNumber + 1, 'first');
  }

  private say(text: string, onDone: () => void): void {
    const token = ++this.token;
    this.deps.tts.stop();
    this.deps.tts.speak(text, {
      rate: this.rate,
      onDone: () => {
        if (token === this.token && !this.disposed) onDone();
      },
      onError: (error) => {
        if (token !== this.token || this.disposed) return;
        this.status = 'error';
        this.message = error instanceof Error ? error.message : 'Lỗi đọc giọng nói';
        this.emit();
      },
    });
  }

  /** Đọc một câu thông báo rồi dừng (không tự đọc tiếp). */
  private sayOnce(text: string): void {
    this.status = 'playing';
    this.emit();
    this.say(text, () => {
      this.status = 'paused';
      this.emit();
    });
  }

  private speakSequence(texts: string[]): void {
    const speakAt = (index: number): void => {
      if (index >= texts.length) {
        this.status = 'paused';
        this.message = null;
        this.emit();
        return;
      }
      this.status = 'playing';
      this.emit();
      this.say(texts[index], () => speakAt(index + 1));
    };
    speakAt(0);
  }

  /** Đọc mọi element thuộc `types` trên trang (không đọc loại khác), rồi dừng ở element đầu tiên đã lọc. */
  private readFiltered(
    types: ElementType[],
    missing: string,
    intro: (count: number) => string,
    unitsOf: (el: ReaderElement, k: number) => string[],
  ): void {
    const matched = this.elements
      .map((el, index) => ({ el, index }))
      .filter(({ el }) => types.includes(el.type));
    if (matched.length === 0) return this.sayOnce(missing);
    this.elementIndex = matched[0].index;
    this.sentenceIndex = 0;
    this.speakSequence([intro(matched.length), ...matched.flatMap(({ el }, k) => unitsOf(el, k + 1))]);
  }

  /** Tìm element cùng loại tại vị trí hiện tại, sau đó là các element phía sau, cuối cùng là cả trang. */
  private readNearest(types: ElementType[], missing: string, unitsOf: (el: ReaderElement) => string[]): void {
    const matches = (el: ReaderElement | undefined): el is ReaderElement => Boolean(el) && types.includes(el!.type);
    let index = this.elements.findIndex((el, i) => i >= this.elementIndex && matches(el));
    if (index < 0) index = this.elements.findIndex(matches);
    if (index < 0) return this.sayOnce(missing);
    this.elementIndex = index;
    this.sentenceIndex = 0;
    this.speakSequence(unitsOf(this.elements[index]));
  }
}
