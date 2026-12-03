import type { Book, PageData } from '../types';
import { DEFAULT_CATEGORY } from '../types';

let seq = 0;
export const newId = () => `book-${Date.now()}-${seq++}`;

export const emptyBook = (): Book => ({
  id: newId(),
  category: DEFAULT_CATEGORY,
  cover: null,
  title: '',
  description: '',
});

/** 홀수 권일 때 캐릭터 말풍선 기본 문구 (통이미지에 포함된 문구와 동일 컨셉) */
export const DEFAULT_BUBBLE_TEXT = '어떤 책부터\n읽어볼까~??';

/** 기본 권수 */
export const DEFAULT_BOOK_COUNT = 2;

/** 입력된 내용이 하나라도 있는 도서인지 */
export const bookHasContent = (b: Book): boolean =>
  !!(b.title.trim() || b.description.trim() || b.category.trim() || b.cover);

/** 기본값: 접속 시점의 연·월 + 초등/중등 각각 빈 도서 2권 (플레이스홀더 표시) */
export const createDefaultData = (): PageData => ({
  schoolType: 'elementary',
  year: new Date().getFullYear(),
  month: new Date().getMonth() + 1,
  booksByType: {
    elementary: Array.from({ length: DEFAULT_BOOK_COUNT }, emptyBook),
    middle: Array.from({ length: DEFAULT_BOOK_COUNT }, emptyBook),
  },
  bubbleText: DEFAULT_BUBBLE_TEXT,
});
