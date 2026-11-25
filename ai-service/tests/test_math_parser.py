import pytest

from app.pipeline.formula.math_parser import read_math


@pytest.mark.parametrize(
    "expr,expected",
    [
        (r"\frac{a}{b}", "a phần b"),
        (r"x^2 + y^2 = z^2", "x bình phương cộng y bình phương bằng z bình phương"),
        (r"x^{n}", "x mũ n"),
        (r"\sqrt{x}", "căn bậc hai của x"),
        (r"\sqrt[3]{x}", "căn bậc 3 của x"),
        (r"a_1", "a chỉ số 1"),
        (r"\sum_{i=1}^{n} i", "tổng từ i bằng 1 đến n của i"),
        (r"\int_0^1 x dx", "tích phân từ 0 đến 1 của x d x"),
        (r"\alpha \leq \pi", "anpha nhỏ hơn hoặc bằng pi"),
        (r"3,5", "3 phẩy 5"),
        ("x² + 1", "x bình phương cộng 1"),
        ("a ≠ b", "a khác b"),
    ],
)
def test_read_math(expr, expected):
    assert read_math(expr) == expected


def test_empty():
    assert read_math("  $$ ") == ""


def test_unknown_command_does_not_crash():
    assert "foo" in read_math(r"\foo{x}")
