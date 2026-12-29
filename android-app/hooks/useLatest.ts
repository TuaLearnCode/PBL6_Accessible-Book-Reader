import { useLayoutEffect, useRef } from 'react';

/**
 * Ref luôn giữ giá trị mới nhất, cho callback/effect đọc mà không phải đưa vào deps. Cập nhật sau mỗi lần commit
 * (useLayoutEffect, trước mọi effect thường) thay vì gán `ref.current` ngay trong lúc render.
 */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}
