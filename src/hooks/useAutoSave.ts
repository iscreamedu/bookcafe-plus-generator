import { useEffect, useRef, useState } from 'react';
import type { Book, PageData, SchoolType } from '../types';
import { MIN_BOOKS, normalizeCategory } from '../types';
import { createDefaultData } from '../utils/sampleData';

const STORAGE_KEY = 'bookcafe-plus-generator';

/**
 * 저장된 데이터를 현재 형식으로 정규화.
 * - 카테고리(자유 텍스트 → 라벨 id)
 * - 구버전 형식(단일 books 배열 → 초등/중등 분리 booksByType) 이관
 */
export function normalizePageData(raw: unknown): PageData {
  const base = createDefaultData();
  const data = raw as Partial<PageData> & { books?: Book[] };

  const normBooks = (books: unknown): Book[] | null =>
    Array.isArray(books) && books.length >= MIN_BOOKS
      ? (books as Book[]).map((b) => ({
          ...b,
          category: normalizeCategory(b.category),
        }))
      : null;

  const schoolType: SchoolType = data.schoolType === 'middle' ? 'middle' : 'elementary';

  let booksByType = base.booksByType;
  if (data.booksByType) {
    booksByType = {
      elementary: normBooks(data.booksByType.elementary) ?? base.booksByType.elementary,
      middle: normBooks(data.booksByType.middle) ?? base.booksByType.middle,
    };
  } else if (data.books) {
    // 구버전: 하나의 목록만 있었음 → 저장 당시 유형 쪽에 배치
    const migrated = normBooks(data.books);
    if (migrated) booksByType = { ...base.booksByType, [schoolType]: migrated };
  }

  return {
    schoolType,
    year: typeof data.year === 'number' ? data.year : base.year,
    month: typeof data.month === 'number' ? data.month : base.month,
    booksByType,
    bubbleText: typeof data.bubbleText === 'string' ? data.bubbleText : base.bubbleText,
  };
}

/**
 * 초기값 반환.
 * 저장은 sessionStorage(탭 세션 한정)에만 하므로, 링크로 새로 들어오면 항상 빈 화면.
 * 같은 탭에서 새로고침한 경우에는 세션 데이터를 복원해 작업 손실을 막는다.
 */
export function loadInitialData(): PageData {
  // 예전 버전이 localStorage에 남긴 데이터는 더 이상 사용하지 않으므로 정리
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // 무시
  }
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed && (parsed.booksByType || Array.isArray(parsed.books))) {
        return normalizePageData(parsed);
      }
    }
  } catch {
    // 손상된 데이터는 무시하고 기본값 사용
  }
  return createDefaultData();
}

/** data 변경 시 0.5초 디바운스로 sessionStorage에 자동 저장 (탭 세션 동안만 유지) */
export function useAutoSave(data: PageData): 'saved' | 'saving' | 'error' {
  const [status, setStatus] = useState<'saved' | 'saving' | 'error'>('saved');
  const timer = useRef<number>();

  useEffect(() => {
    setStatus('saving');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(data));
        setStatus('saved');
      } catch {
        // 표지 이미지가 많아 용량 한도를 초과한 경우
        setStatus('error');
      }
    }, 500);
    return () => window.clearTimeout(timer.current);
  }, [data]);

  return status;
}
