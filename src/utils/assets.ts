/**
 * 디자인 에셋 경로.
 * 배경·캐릭터·푸터 등 유형별 에셋은 styles/preview.css에서
 * .pv-page--elementary / .pv-page--middle 스코프의 CSS 변수로 참조합니다.
 * public/assets 아래 이미지를 같은 파일명으로 교체하면 그대로 반영됩니다.
 *
 * assets/
 *   elementary/  초등 에셋
 *   middle/      중등 에셋
 *   common/      공통 에셋 (카드 배경, 카테고리 라벨)
 *   title/       헤더 타이틀 아트 (권수_n.png, 신규도서를.png, 만나보세요.png)
 */
const BASE = import.meta.env.BASE_URL + 'assets';

export const assetPaths = {
  /** 헤더 권수 이미지 (권수_1.png ~ 권수_12.png). 없으면 텍스트 폴백 */
  titleCount: (count: number) => `${BASE}/title/권수_${count}.png`,
  /** 헤더 "신규 도서를" 아트 */
  titleMain: () => `${BASE}/title/신규도서를.png`,
  /** 헤더 "만나보세요!" 아트 */
  titleLine2: () => `${BASE}/title/만나보세요.png`,
  /** 카테고리 라벨 리본 이미지 (문구 포함, 초등·중등 공통) */
  categoryLabel: (categoryId: string) =>
    `${BASE}/common/labels/${categoryId}.png`,
  /** 카드 배경 (book area, 스트록 포함) */
  cardBox: () => `${BASE}/common/card-box.png`,
};
