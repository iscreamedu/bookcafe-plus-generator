/** 초등 / 중등 구분 */
export type SchoolType = 'elementary' | 'middle';

/** 카테고리 = 라벨 리본에 표시할 자유 입력 텍스트 */
export type Category = string;

/** 표지 이미지의 프레임 내 배치 (스케일 배율 + 중심 기준 오프셋 px) */
export interface CoverTransform {
  scale: number;
  x: number;
  y: number;
}

export const DEFAULT_COVER_TRANSFORM: CoverTransform = { scale: 1, x: 0, y: 0 };

/** 도서 1권 정보 */
export interface Book {
  id: string;
  category: Category;
  /** 표지 이미지 (data URL). 없으면 플레이스홀더 표시 */
  cover: string | null;
  title: string;
  description: string;
  /** 고정 프레임(243x333) 안에서의 표지 크기·위치 조정값 */
  coverTransform?: CoverTransform;
}

/** 페이지 전체 데이터 (localStorage / JSON Export 대상)
 *  초등/중등 도서 목록을 따로 보관하며, schoolType은 현재 편집·미리보기 중인 유형 */
export interface PageData {
  schoolType: SchoolType;
  year: number;
  month: number; // 1 ~ 12
  booksByType: Record<SchoolType, Book[]>;
  /** 홀수 권일 때 캐릭터 말풍선 문구 */
  bubbleText: string;
}

export const otherSchoolType = (t: SchoolType): SchoolType =>
  t === 'elementary' ? 'middle' : 'elementary';

export const MIN_BOOKS = 2;
/** 숫자 낱자 조합으로 12권 초과도 표시 가능.
 *  상한 30은 JPG 저장 시 브라우저 캔버스 최대 높이(약 16,000px) 제한을 고려한 값 */
export const MAX_BOOKS = 30;

export const SCHOOL_LABEL: Record<SchoolType, string> = {
  elementary: '초등',
  middle: '중등',
};

/** 새 도서의 기본 카테고리 (빈 값 → 입력 전 플레이스홀더 표시) */
export const DEFAULT_CATEGORY: Category = '';

/** 카테고리 자유 입력값 정규화 (앞뒤 공백 제거) */
export function normalizeCategory(raw: string): Category {
  return (raw ?? '').trim();
}
