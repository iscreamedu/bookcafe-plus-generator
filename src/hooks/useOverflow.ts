import { useEffect, useState, type RefObject } from 'react';

/**
 * 요소의 내용이 지정된 영역을 넘는지(스크롤이 생기는지) 감지.
 * 제목/소개 문구가 카드 영역을 벗어나면 경고를 띄우는 데 사용합니다.
 */
export function useOverflow(
  ref: RefObject<HTMLElement>,
  deps: unknown[],
): boolean {
  const [overflow, setOverflow] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () =>
      setOverflow(el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    // 고정 크기 요소는 웹폰트 적용 후에도 리사이즈 이벤트가 없으므로 직접 재측정
    document.fonts?.ready.then(check).catch(() => {});
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return overflow;
}
