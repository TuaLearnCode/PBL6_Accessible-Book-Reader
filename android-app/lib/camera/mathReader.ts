/**
 * Đọc công thức thành câu tiếng Việt (port nguyên từ ai-service/app/pipeline/formula/math_parser.py,
 * RuleMathReader). Camera-mode chạy trên máy nên không có LLM, chỉ dùng luật.
 */

const GREEK: Record<string, string> = {
  alpha: 'anpha', beta: 'bê ta', gamma: 'gam ma', delta: 'đen ta',
  epsilon: 'ép xi lon', varepsilon: 'ép xi lon', zeta: 'zê ta', eta: 'ê ta',
  theta: 'tê ta', lambda: 'lam đa', mu: 'muy', nu: 'nuy', xi: 'xi',
  pi: 'pi', rho: 'rô', sigma: 'xích ma', tau: 'tau', phi: 'phi',
  varphi: 'phi', chi: 'khi', psi: 'psi', omega: 'ô mê ga',
  Delta: 'đen ta hoa', Sigma: 'xích ma hoa', Omega: 'ô mê ga hoa',
  Pi: 'pi hoa', Phi: 'phi hoa', Gamma: 'gam ma hoa', Lambda: 'lam đa hoa',
};

const SYMBOLS: Record<string, string> = {
  '=': 'bằng', '+': 'cộng', '-': 'trừ', '−': 'trừ', '*': 'nhân', '/': 'chia',
  '<': 'nhỏ hơn', '>': 'lớn hơn', '(': 'mở ngoặc', ')': 'đóng ngoặc',
  '[': 'mở ngoặc vuông', ']': 'đóng ngoặc vuông', '|': 'giá trị tuyệt đối',
  ',': 'phẩy', ';': 'chấm phẩy', ':': 'hai chấm', '!': 'giai thừa', '%': 'phần trăm',
  '×': 'nhân', '·': 'nhân', '÷': 'chia', '±': 'cộng trừ', '≤': 'nhỏ hơn hoặc bằng',
  '≥': 'lớn hơn hoặc bằng', '≠': 'khác', '≈': 'xấp xỉ', '∞': 'vô cực',
  '√': 'căn bậc hai của', '∑': 'tổng', '∫': 'tích phân', '∂': 'đạo hàm riêng',
  'π': 'pi', '°': 'độ', '→': 'tiến tới', '∈': 'thuộc', '∉': 'không thuộc',
  '⊂': 'là tập con của', '∪': 'hợp', '∩': 'giao', '∀': 'với mọi', '∃': 'tồn tại',
  '²': 'bình phương', '³': 'lập phương', 'Δ': 'đen ta', 'α': 'anpha', 'β': 'bê ta',
  'θ': 'tê ta', 'λ': 'lam đa', 'μ': 'muy', 'σ': 'xích ma', 'φ': 'phi', 'ω': 'ô mê ga',
};

const COMMANDS: Record<string, string> = {
  times: 'nhân', cdot: 'nhân', div: 'chia', pm: 'cộng trừ', mp: 'trừ cộng',
  leq: 'nhỏ hơn hoặc bằng', le: 'nhỏ hơn hoặc bằng', geq: 'lớn hơn hoặc bằng',
  ge: 'lớn hơn hoặc bằng', neq: 'khác', ne: 'khác', approx: 'xấp xỉ',
  infty: 'vô cực', to: 'tiến tới', rightarrow: 'suy ra', Rightarrow: 'suy ra',
  Leftrightarrow: 'tương đương', in: 'thuộc', notin: 'không thuộc',
  subset: 'là tập con của', cup: 'hợp', cap: 'giao', forall: 'với mọi',
  exists: 'tồn tại', circ: 'độ', partial: 'đạo hàm riêng', ldots: 'và cứ thế',
  cdots: 'và cứ thế', angle: 'góc', perp: 'vuông góc với', parallel: 'song song với',
  triangle: 'tam giác', sin: 'sin', cos: 'cos', tan: 'tang', cot: 'cô tang',
  log: 'lô ga', ln: 'lô ga tự nhiên', lg: 'lô ga thập phân', exp: 'mũ ê',
  left: '', right: '', quad: '', qquad: '', displaystyle: '', ',': '', ';': '',
  '!': '', ' ': '', '%': 'phần trăm', '&': '',
};

const TOKEN = /\\[a-zA-Z]+|\\[\s\S]|[{}^_]|\d+(?:[.,]\d+)?|[A-Za-z]|\s+|[\s\S]/gu;
const ORDINALS: Record<string, string> = { '2': 'bình phương', '3': 'lập phương' };
const BIG_OPS = new Set(['\\sum', '\\int', '\\prod', '\\lim', '∑', '∫']);
const NUMBER = /^\d+(?:[.,]\d+)?$/;

function readNumberOrWord(tok: string): string {
  if (NUMBER.test(tok)) return tok.replace(/[.,]/g, ' phẩy ');
  return SYMBOLS[tok] ?? tok;
}

function bigOperator(base: string, sub: string | null, sup: string | null, tok: string): string {
  if (tok === '\\lim') return sub ? `${base} khi ${sub} của` : base;
  const parts = [base];
  if (sub && sup) parts.push(`từ ${sub} đến ${sup} của`);
  else if (sub) parts.push(`với ${sub} của`);
  else parts.push('của');
  return parts.join(' ');
}

class Parser {
  private readonly t: string[];
  private i = 0;

  constructor(tokens: string[]) {
    this.t = tokens.filter((x) => x.trim() !== '');
  }

  private peek(): string | null {
    return this.i < this.t.length ? this.t[this.i] : null;
  }

  private next(): string | null {
    const tok = this.peek();
    this.i += 1;
    return tok;
  }

  parseSeq(untilBrace = false): string {
    const parts: string[] = [];
    let tok: string | null;
    while ((tok = this.peek()) !== null) {
      if (tok === '}') {
        if (untilBrace) break;
        this.i += 1;
        continue;
      }
      const piece = this.parseAtomWithScripts();
      if (piece) parts.push(piece);
    }
    return parts.join(' ');
  }

  private parseGroup(): string {
    const tok = this.peek();
    if (tok === '{') {
      this.i += 1;
      const inner = this.parseSeq(true);
      if (this.peek() === '}') this.i += 1;
      return inner;
    }
    if (tok === null) return '';
    return this.parseAtom();
  }

  private optBracket(): string | null {
    if (this.peek() !== '[') return null;
    this.i += 1;
    const buf: string[] = [];
    while (this.peek() !== null && this.peek() !== ']') buf.push(this.next() ?? '');
    this.i += 1;
    return buf.map(readNumberOrWord).join(' ');
  }

  private parseAtomWithScripts(): string {
    const baseTok = this.peek();
    const base = this.parseAtom();
    let sub: string | null = null;
    let sup: string | null = null;
    while (this.peek() === '^' || this.peek() === '_') {
      const op = this.next();
      const val = this.parseGroup();
      if (op === '^') sup = val;
      else sub = val;
    }
    if (baseTok !== null && BIG_OPS.has(baseTok)) return bigOperator(base, sub, sup, baseTok);
    let out = base;
    if (sub) out += ` chỉ số ${sub}`;
    if (sup) out += ` ${ORDINALS[sup] ?? `mũ ${sup}`}`;
    return out.trim();
  }

  private parseAtom(): string {
    const tok = this.next();
    if (tok === null) return '';
    if (tok === '{') {
      this.i -= 1;
      return this.parseGroup();
    }
    if (tok.startsWith('\\')) return this.command(tok.slice(1));
    return readNumberOrWord(tok);
  }

  private command(name: string): string {
    if (name === 'frac' || name === 'dfrac') {
      const num = this.parseGroup();
      const den = this.parseGroup();
      return `${num} phần ${den}`;
    }
    if (name === 'sqrt') {
      const idx = this.optBracket();
      const arg = this.parseGroup();
      if (idx && idx.trim() !== '2' && idx.trim() !== 'hai') return `căn bậc ${idx} của ${arg}`;
      return `căn bậc hai của ${arg}`;
    }
    if (['text', 'mathrm', 'mathbf', 'mathit', 'operatorname', 'mathbb'].includes(name)) return this.parseGroup();
    if (name === 'overline' || name === 'bar') return `đoạn ${this.parseGroup()}`;
    if (name === 'vec') return `véc tơ ${this.parseGroup()}`;
    if (name === 'hat') return `${this.parseGroup()} mũ`;
    const big: Record<string, string> = { sum: 'tổng', int: 'tích phân', prod: 'tích', lim: 'giới hạn' };
    if (name in big) return big[name];
    if (name in GREEK) return GREEK[name];
    if (name in COMMANDS) return COMMANDS[name];
    if (['(', ')', '[', ']', '{', '}'].includes(name)) return SYMBOLS[name] ?? '';
    return name; // lệnh lạ: đọc nguyên tên
  }
}

/** LaTeX hoặc ký hiệu Unicode -> câu đọc tiếng Việt. */
export function readMath(expr: string): string {
  const clean = expr.trim().replace(/^\$+|\$+$/g, '').replace(/\\\[|\\\]/g, '');
  if (!clean) return '';
  const parser = new Parser(clean.match(TOKEN) ?? []);
  return parser.parseSeq().replace(/\s+/g, ' ').trim();
}
