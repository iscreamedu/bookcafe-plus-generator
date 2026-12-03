import { useCallback, useRef, useState } from 'react';

export type NoticeLevel = 'info' | 'warn' | 'error';

export interface Notice {
  id: number;
  level: NoticeLevel;
  text: string;
}

export type Notify = (level: NoticeLevel, text: string) => void;

const MAX_NOTICES = 5;

/**
 * 작업 관련 안내(notice/alert)를 한곳에 모으는 훅.
 * 모든 안내는 왼쪽 패널의 점검 패널에 표시됩니다.
 */
export function useNotices() {
  const [notices, setNotices] = useState<Notice[]>([]);
  const seq = useRef(0);

  const notify: Notify = useCallback((level, text) => {
    seq.current += 1;
    const id = seq.current;
    setNotices((prev) => [{ id, level, text }, ...prev.filter((n) => n.text !== text)].slice(0, MAX_NOTICES));
  }, []);

  const dismiss = useCallback(
    (id: number) => setNotices((prev) => prev.filter((n) => n.id !== id)),
    [],
  );

  const clear = useCallback(() => setNotices([]), []);

  return { notices, notify, dismiss, clear };
}
