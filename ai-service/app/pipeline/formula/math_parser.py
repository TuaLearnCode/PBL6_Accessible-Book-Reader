"""Math Parser rule-based: LaTeX / ký hiệu Unicode -> cách đọc tiếng Việt tự nhiên."""
from __future__ import annotations

import re

GREEK = {
    "alpha": "anpha", "beta": "bê ta", "gamma": "gam ma", "delta": "đen ta",
    "epsilon": "ép xi lon", "varepsilon": "ép xi lon", "zeta": "zê ta", "eta": "ê ta",
    "theta": "tê ta", "lambda": "lam đa", "mu": "muy", "nu": "nuy", "xi": "xi",
    "pi": "pi", "rho": "rô", "sigma": "xích ma", "tau": "tau", "phi": "phi",
    "varphi": "phi", "chi": "khi", "psi": "psi", "omega": "ô mê ga",
    "Delta": "đen ta hoa", "Sigma": "xích ma hoa", "Omega": "ô mê ga hoa",
    "Pi": "pi hoa", "Phi": "phi hoa", "Gamma": "gam ma hoa", "Lambda": "lam đa hoa",
}

SYMBOLS = {
    "=": "bằng", "+": "cộng", "-": "trừ", "−": "trừ", "*": "nhân", "/": "chia",
    "<": "nhỏ hơn", ">": "lớn hơn", "(": "mở ngoặc", ")": "đóng ngoặc",
    "[": "mở ngoặc vuông", "]": "đóng ngoặc vuông", "|": "giá trị tuyệt đối",
    ",": "phẩy", ";": "chấm phẩy", ":": "hai chấm", "!": "giai thừa", "%": "phần trăm",
    "×": "nhân", "·": "nhân", "÷": "chia", "±": "cộng trừ", "≤": "nhỏ hơn hoặc bằng",
    "≥": "lớn hơn hoặc bằng", "≠": "khác", "≈": "xấp xỉ", "∞": "vô cực",
    "√": "căn bậc hai của", "∑": "tổng", "∫": "tích phân", "∂": "đạo hàm riêng",
    "π": "pi", "°": "độ", "→": "tiến tới", "∈": "thuộc", "∉": "không thuộc",
    "⊂": "là tập con của", "∪": "hợp", "∩": "giao", "∀": "với mọi", "∃": "tồn tại",
    "²": "bình phương", "³": "lập phương", "Δ": "đen ta", "α": "anpha", "β": "bê ta",
    "θ": "tê ta", "λ": "lam đa", "μ": "muy", "σ": "xích ma", "φ": "phi", "ω": "ô mê ga",
}

COMMANDS = {
    "times": "nhân", "cdot": "nhân", "div": "chia", "pm": "cộng trừ", "mp": "trừ cộng",
    "leq": "nhỏ hơn hoặc bằng", "le": "nhỏ hơn hoặc bằng", "geq": "lớn hơn hoặc bằng",
    "ge": "lớn hơn hoặc bằng", "neq": "khác", "ne": "khác", "approx": "xấp xỉ",
    "infty": "vô cực", "to": "tiến tới", "rightarrow": "suy ra", "Rightarrow": "suy ra",
    "Leftrightarrow": "tương đương", "in": "thuộc", "notin": "không thuộc",
    "subset": "là tập con của", "cup": "hợp", "cap": "giao", "forall": "với mọi",
    "exists": "tồn tại", "circ": "độ", "partial": "đạo hàm riêng", "ldots": "và cứ thế",
    "cdots": "và cứ thế", "angle": "góc", "perp": "vuông góc với", "parallel": "song song với",
    "triangle": "tam giác", "sin": "sin", "cos": "cos", "tan": "tang", "cot": "cô tang",
    "log": "lô ga", "ln": "lô ga tự nhiên", "lg": "lô ga thập phân", "exp": "mũ ê",
    "left": "", "right": "", "quad": "", "qquad": "", "displaystyle": "", ",": "", ";": "",
    "!": "", " ": "", "%": "phần trăm", "&": "",
}

_TOKEN = re.compile(r"\\[a-zA-Z]+|\\.|[{}^_]|\d+(?:[.,]\d+)?|[A-Za-z]|\s+|.", re.S)
_ORDINALS = {"2": "bình phương", "3": "lập phương"}
_BIG_OPS = ("\\sum", "\\int", "\\prod", "\\lim", "∑", "∫")


def _read_number_or_word(tok: str) -> str:
    if re.fullmatch(r"\d+(?:[.,]\d+)?", tok):
        return re.sub(r"[.,]", " phẩy ", tok)
    if tok in SYMBOLS:
        return SYMBOLS[tok]
    return tok


class _Parser:
    def __init__(self, tokens: list[str]):
        self.t = [x for x in tokens if not x.isspace()]
        self.i = 0

    def peek(self) -> str | None:
        return self.t[self.i] if self.i < len(self.t) else None

    def next(self) -> str | None:
        tok = self.peek()
        self.i += 1
        return tok

    def parse_seq(self, until_brace: bool = False) -> str:
        parts: list[str] = []
        while (tok := self.peek()) is not None:
            if tok == "}":
                if until_brace:
                    break
                self.i += 1
                continue
            piece = self.parse_atom_with_scripts()
            if piece:
                parts.append(piece)
        return " ".join(parts)

    def parse_group(self) -> str:
        tok = self.peek()
        if tok == "{":
            self.i += 1
            inner = self.parse_seq(until_brace=True)
            if self.peek() == "}":
                self.i += 1
            return inner
        if tok is None:
            return ""
        return self.parse_atom()

    def _opt_bracket(self) -> str | None:
        if self.peek() != "[":
            return None
        self.i += 1
        buf: list[str] = []
        while self.peek() not in (None, "]"):
            buf.append(self.next() or "")
        self.i += 1
        return " ".join(_read_number_or_word(b) for b in buf)

    def parse_atom_with_scripts(self) -> str:
        base_tok = self.peek()
        base = self.parse_atom()
        sub = sup = None
        while self.peek() in ("^", "_"):
            op = self.next()
            val = self.parse_group()
            if op == "^":
                sup = val
            else:
                sub = val
        if base_tok in _BIG_OPS:
            return _big_operator(base, sub, sup, base_tok)
        out = base
        if sub:
            out += f" chỉ số {sub}"
        if sup:
            out += " " + _ORDINALS.get(sup, f"mũ {sup}")
        return out.strip()

    def parse_atom(self) -> str:
        tok = self.next()
        if tok is None:
            return ""
        if tok == "{":
            self.i -= 1
            return self.parse_group()
        if tok.startswith("\\"):
            return self._command(tok[1:])
        return _read_number_or_word(tok)

    def _command(self, name: str) -> str:
        if name in ("frac", "dfrac"):
            num, den = self.parse_group(), self.parse_group()
            return f"{num} phần {den}"
        if name == "sqrt":
            idx = self._opt_bracket()
            arg = self.parse_group()
            if idx and idx.strip() not in ("2", "hai"):
                return f"căn bậc {idx} của {arg}"
            return f"căn bậc hai của {arg}"
        if name in ("text", "mathrm", "mathbf", "mathit", "operatorname", "mathbb"):
            return self.parse_group()
        if name in ("overline", "bar"):
            return f"đoạn {self.parse_group()}"
        if name == "vec":
            return f"véc tơ {self.parse_group()}"
        if name == "hat":
            return f"{self.parse_group()} mũ"
        if name in ("sum", "int", "prod", "lim"):
            return {"sum": "tổng", "int": "tích phân", "prod": "tích", "lim": "giới hạn"}[name]
        if name in GREEK:
            return GREEK[name]
        if name in COMMANDS:
            return COMMANDS[name]
        if name in ("(", ")", "[", "]", "{", "}"):
            return SYMBOLS.get(name, "")
        return name  # lệnh lạ: đọc nguyên tên


def _big_operator(base: str, sub: str | None, sup: str | None, tok: str) -> str:
    if tok == "\\lim":
        return f"{base} khi {sub} của" if sub else base
    parts = [base]
    if sub and sup:
        parts.append(f"từ {sub} đến {sup} của")
    elif sub:
        parts.append(f"với {sub} của")
    else:
        parts.append("của")
    return " ".join(parts)


def read_math(expr: str) -> str:
    """LaTeX hoặc ký hiệu Unicode -> câu đọc tiếng Việt."""
    expr = expr.strip().strip("$").replace("\\[", "").replace("\\]", "")
    if not expr:
        return ""
    parser = _Parser(_TOKEN.findall(expr))
    return re.sub(r"\s+", " ", parser.parse_seq()).strip()


class RuleMathReader:
    def read(self, expr: str) -> str:
        return read_math(expr)
