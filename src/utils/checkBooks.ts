import type { Book, PageData, SchoolType } from '../types';
import { DEFAULT_COVER_TRANSFORM, SCHOOL_LABEL } from '../types';
import { applyMatches, proofread, type ProofField, type ProofMatch } from './proofread';
import { getImageSize } from './imageFile';

export type IssueSeverity = 'error' | 'warn';
export type IssueKind =
  | 'missing'
  | 'spelling'
  | 'spacing'
  | 'format'
  | 'overflow'
  | 'resolution'
  | 'duplicate';

export type IssueField = 'cover' | 'category' | 'title' | 'description';

export interface CheckIssue {
  id: string;
  severity: IssueSeverity;
  kind: IssueKind;
  schoolType: SchoolType;
  bookId: string;
  /** 1부터 시작하는 도서 순번 */
  bookNo: number;
  bookTitle: string;
  field: IssueField;
  message: string;
  /** 자동 수정이 가능한 경우의 교정 정보 */
  fix?: ProofMatch;
  /** 교정 전/후 문맥 미리보기 */
  before?: string;
  after?: string;
}

export const FIELD_LABEL: Record<IssueField, string> = {
  cover: '표지 이미지',
  category: '카테고리',
  title: '제목',
  description: '소개 문구',
};

/** 카드 프레임(표지 고정 영역)과 동일한 값 — BookCard.tsx */
const FRAME_W = 243;
const FRAME_H = 333;

const isEmptyBook = (b: Book) => !b.title && !b.description && !b.cover && !b.category;

/** 미리보기 DOM에서 넘침 표시(.is-overflow)가 있는 도서 id → 넘친 필드들 */
export function collectOverflow(): Map<string, Set<IssueField>> {
  const out = new Map<string, Set<IssueField>>();
  document.querySelectorAll<HTMLElement>('.pv-grid .pv-card[data-book-id]').forEach((card) => {
    const id = card.dataset.bookId!;
    const fields = new Set<IssueField>();
    if (card.querySelector('.pv-card__title.is-overflow')) fields.add('title');
    if (card.querySelector('.pv-card__desc.is-overflow')) fields.add('description');
    if (card.querySelector('.pv-card__ribbon-text.is-overflow')) fields.add('category');
    if (fields.size) out.set(id, fields);
  });
  return out;
}

const ctx = (text: string, m: ProofMatch, replaced: boolean) => {
  const from = Math.max(0, m.start - 6);
  const to = Math.min(text.length, m.end + 6);
  const mid = replaced ? m.replacement : text.slice(m.start, m.end);
  const pre = text.slice(from, m.start);
  const post = text.slice(m.end, to);
  return `${from > 0 ? '…' : ''}${pre}${mid}${post}${to < text.length ? '…' : ''}`.replace(/\n/g, ' ');
};

/** 현재 입력 내용을 점검 (현재 유형은 항상, 다른 유형은 입력이 있을 때만) */
export async function checkAll(
  data: PageData,
  overflow: Map<string, Set<IssueField>>,
): Promise<CheckIssue[]> {
  const issues: CheckIssue[] = [];
  const types: SchoolType[] = [data.schoolType];
  const other: SchoolType = data.schoolType === 'elementary' ? 'middle' : 'elementary';
  if (data.booksByType[other].some((b) => !isEmptyBook(b))) types.push(other);

  for (const type of types) {
    const books = data.booksByType[type];
    const titleCount = new Map<string, number>();
    books.forEach((b) => {
      const t = b.title.trim();
      if (t) titleCount.set(t, (titleCount.get(t) ?? 0) + 1);
    });

    for (let i = 0; i < books.length; i++) {
      const book = books[i];
      const base = {
        schoolType: type,
        bookId: book.id,
        bookNo: i + 1,
        bookTitle: book.title.trim(),
      };
      let seq = 0;
      const push = (
        partial: Omit<CheckIssue, 'id' | 'schoolType' | 'bookId' | 'bookNo' | 'bookTitle'>,
      ) => issues.push({ ...base, id: `${type}-${book.id}-${seq++}`, ...partial });

      // ── 필수 입력 누락 ──
      if (!book.cover) {
        push({ severity: 'error', kind: 'missing', field: 'cover', message: '표지 이미지가 없습니다.' });
      }
      if (!book.title.trim()) {
        push({ severity: 'error', kind: 'missing', field: 'title', message: '제목이 비어 있습니다.' });
      }
      if (!book.description.trim()) {
        push({ severity: 'error', kind: 'missing', field: 'description', message: '소개 문구가 비어 있습니다.' });
      }
      if (!book.category.trim()) {
        push({ severity: 'warn', kind: 'missing', field: 'category', message: '카테고리가 비어 있습니다.' });
      }

      // ── 중복 제목 ──
      const t = book.title.trim();
      if (t && (titleCount.get(t) ?? 0) > 1) {
        push({ severity: 'warn', kind: 'duplicate', field: 'title', message: `같은 제목의 도서가 ${titleCount.get(t)}권 있습니다.` });
      }

      // ── 맞춤법·띄어쓰기·표기 ──
      (['title', 'description', 'category'] as ProofField[]).forEach((field) => {
        const text = book[field];
        for (const m of proofread(field, text)) {
          push({
            severity: m.kind === 'spelling' ? 'error' : 'warn',
            kind: m.kind,
            field,
            message: m.message,
            fix: m,
            before: ctx(text, m, false),
            after: ctx(text, m, true),
          });
        }
      });

      // ── 텍스트 넘침 (현재 미리보기 중인 유형만 측정 가능) ──
      if (type === data.schoolType) {
        overflow.get(book.id)?.forEach((field) =>
          push({
            severity: 'error',
            kind: 'overflow',
            field,
            message: `${FIELD_LABEL[field]}가 정해진 영역을 넘칩니다. 글을 줄여 주세요.`,
          }),
        );
      }

      // ── 표지 해상도 ──
      if (book.cover) {
        try {
          const { w, h } = await getImageSize(book.cover);
          const ratio = w / h;
          const dispW = ratio > FRAME_W / FRAME_H ? FRAME_W : FRAME_H * ratio;
          const scale = (book.coverTransform ?? DEFAULT_COVER_TRANSFORM).scale;
          if (w < dispW * scale) {
            push({
              severity: 'warn',
              kind: 'resolution',
              field: 'cover',
              message: `표지 해상도가 낮아 흐릿하게 보일 수 있습니다. (${w}×${h}px) 원본 이미지로 교체해 주세요.`,
            });
          }
        } catch {
          /* 읽을 수 없는 이미지는 건너뜀 */
        }
      }
    }
  }
  return issues;
}

/** 자동 수정 가능한 이슈들을 데이터에 적용 */
export function applyIssueFixes(data: PageData, issues: CheckIssue[]): PageData {
  const byBook = new Map<string, Map<ProofField, ProofMatch[]>>();
  for (const issue of issues) {
    if (!issue.fix || issue.field === 'cover') continue;
    const key = `${issue.schoolType}:${issue.bookId}`;
    const fields = byBook.get(key) ?? new Map<ProofField, ProofMatch[]>();
    const list = fields.get(issue.field as ProofField) ?? [];
    list.push(issue.fix);
    fields.set(issue.field as ProofField, list);
    byBook.set(key, fields);
  }
  if (byBook.size === 0) return data;

  const booksByType = { ...data.booksByType };
  (['elementary', 'middle'] as SchoolType[]).forEach((type) => {
    booksByType[type] = booksByType[type].map((book) => {
      const fields = byBook.get(`${type}:${book.id}`);
      if (!fields) return book;
      const patch: Partial<Book> = {};
      fields.forEach((matches, field) => {
        patch[field] = applyMatches(book[field], matches);
      });
      return { ...book, ...patch };
    });
  });
  return { ...data, booksByType };
}

/** 내용이 바뀌었는지 판별하기 위한 서명 (표지는 길이만 사용) */
export function dataSignature(data: PageData): string {
  return JSON.stringify(
    (['elementary', 'middle'] as SchoolType[]).map((t) =>
      data.booksByType[t].map((b) => [
        b.id,
        b.category,
        b.title,
        b.description,
        b.cover?.length ?? 0,
        b.coverTransform ?? null,
      ]),
    ),
  ) + `|${data.schoolType}`;
}

export const typeLabel = (t: SchoolType) => SCHOOL_LABEL[t];
