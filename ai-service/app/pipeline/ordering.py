"""Sắp xếp thứ tự đọc (reading order) cho các khối nằm trên một trang, hỗ trợ 1–2 cột."""
from __future__ import annotations

from typing import Callable, TypeVar

T = TypeVar("T")
Box = tuple[float, float, float, float]

FULL_WIDTH_RATIO = 0.6


def order_by_reading(items: list[T], bbox_of: Callable[[T], Box], page_width: float) -> list[T]:
    """Trên→dưới; nếu trang có 2 cột thì đọc hết cột trái rồi mới sang cột phải.

    Khối rộng gần hết trang (tiêu đề, bảng, hình) đóng vai trò phân đoạn: các khối
    phía trên nó được đọc trước, rồi tới nó, rồi tới các khối phía dưới.
    """
    if not items:
        return []
    mid = page_width / 2.0

    def width(it: T) -> float:
        b = bbox_of(it)
        return b[2] - b[0]

    def is_full(it: T) -> bool:
        return width(it) >= FULL_WIDTH_RATIO * page_width

    ordered: list[T] = []
    segment: list[T] = []

    def flush() -> None:
        if not segment:
            return
        left = [s for s in segment if (bbox_of(s)[0] + bbox_of(s)[2]) / 2 < mid]
        right = [s for s in segment if s not in left]
        # chỉ coi là 2 cột khi cả hai bên đều có nội dung
        if left and right:
            ordered.extend(sorted(left, key=lambda s: (bbox_of(s)[1], bbox_of(s)[0])))
            ordered.extend(sorted(right, key=lambda s: (bbox_of(s)[1], bbox_of(s)[0])))
        else:
            ordered.extend(sorted(segment, key=lambda s: (bbox_of(s)[1], bbox_of(s)[0])))
        segment.clear()

    for it in sorted(items, key=lambda s: (bbox_of(s)[1], bbox_of(s)[0])):
        if is_full(it):
            flush()
            ordered.append(it)
        else:
            segment.append(it)
    flush()
    return ordered
