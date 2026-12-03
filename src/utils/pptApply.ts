import type { Book, PageData, SchoolType } from '../types';
import { MAX_BOOKS, MIN_BOOKS } from '../types';
import { emptyBook, newId } from './sampleData';
import type { PptImportResult } from './pptImport';

/** 유형별로 실제 반영될 도서 목록 (없으면 해당 유형은 건드리지 않음) */
export type PptPlan = Record<SchoolType, Book[] | null>;

const cloneBooks = (books: Book[]): Book[] => books.map((b) => ({ ...b, id: newId() }));

/**
 * 파싱 결과를 초등/중등 목록으로 배분.
 *  - 공통(초중등 공통 슬라이드) → 두 유형 모두에, 유형별 슬라이드가 같이 있으면 공통 뒤에 이어 붙임
 *  - 유형 지정이 없는 슬라이드 → 현재 편집 중인 유형에만
 */
export function planPptImport(result: PptImportResult, currentType: SchoolType): PptPlan {
  const { both, elementary, middle, unspecified } = result.books;
  const build = (own: Book[], extra: Book[]) => {
    const list = [...cloneBooks(both), ...cloneBooks(own), ...cloneBooks(extra)];
    return list.length ? list.slice(0, MAX_BOOKS) : null;
  };
  return {
    elementary: build(elementary, currentType === 'elementary' ? unspecified : []),
    middle: build(middle, currentType === 'middle' ? unspecified : []),
  };
}

export type PptApplyMode = 'replace' | 'append';

const isEmptyBook = (b: Book) => !b.title && !b.description && !b.cover && !b.category;

/** 현재 데이터에 계획을 적용한 새 PageData 반환 */
export function applyPptPlan(
  data: PageData,
  result: PptImportResult,
  plan: PptPlan,
  mode: PptApplyMode,
): PageData {
  const next: PageData = { ...data, booksByType: { ...data.booksByType } };
  if (result.year != null) next.year = result.year;
  if (result.month != null && result.month >= 1 && result.month <= 12) next.month = result.month;

  (['elementary', 'middle'] as SchoolType[]).forEach((t) => {
    const incoming = plan[t];
    if (!incoming) return;
    let list: Book[];
    if (mode === 'append') {
      // 끝에 남아 있는 빈 입력폼은 걷어내고 이어 붙임
      const existing = [...data.booksByType[t]];
      while (existing.length && isEmptyBook(existing[existing.length - 1])) existing.pop();
      list = [...existing, ...incoming].slice(0, MAX_BOOKS);
    } else {
      list = [...incoming];
    }
    while (list.length < MIN_BOOKS) list.push(emptyBook());
    next.booksByType[t] = list;
  });
  return next;
}

/** 대상 유형 중 이미 입력된 내용이 있는지 (덮어쓰기 경고용) */
export function hasExistingContent(data: PageData, plan: PptPlan): boolean {
  return (['elementary', 'middle'] as SchoolType[]).some(
    (t) => plan[t] && data.booksByType[t].some((b) => !isEmptyBook(b)),
  );
}
