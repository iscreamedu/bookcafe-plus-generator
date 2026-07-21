import { useEffect, useState } from 'react';
import type { SchoolType } from '../types';
import { assetPaths } from '../utils/assets';

interface Props {
  schoolType: SchoolType;
  year: number;
  month: number;
  bookCount: number;
}

/**
 * 헤더: 연도·월 배지 + "N권의 신규 도서를 만나보세요!" + 캐릭터.
 * 배경(책장·테이블)과 "만나보세요!" 아트, 캐릭터는 PSD에서 추출한
 * 이미지 에셋(CSS 배경)이며, 권수는 title-count 이미지가 있으면
 * 이미지를, 없으면 텍스트를 사용합니다.
 */
export default function Header({ schoolType, year, month, bookCount }: Props) {
  const [countImgOk, setCountImgOk] = useState(true);

  // 권수가 바뀌면 해당 이미지 존재 여부를 다시 확인
  useEffect(() => setCountImgOk(true), [bookCount]);

  // schoolType은 CSS(.pv-page--*) 스코프로 에셋이 결정되므로 여기선 미사용
  void schoolType;

  return (
    <header className="pv-header">
      <div className="pv-header__badge">
        <span>{year}년</span>
        <span className="pv-header__badge-spark" />
        <span>{month}월</span>
      </div>

      <div className="pv-header__title-line1">
        {countImgOk ? (
          <img
            className="pv-header__count-img"
            src={assetPaths.titleCount(bookCount)}
            alt={`${bookCount}권의`}
            onError={() => setCountImgOk(false)}
          />
        ) : (
          <span className="pv-header__count-text">
            <span className="c-point">{bookCount}권</span>
            <span className="c-sub">의</span>
          </span>
        )}
        <img
          className="pv-header__title-main"
          src={assetPaths.titleMain()}
          alt="신규 도서를"
        />
      </div>

      <img
        className="pv-header__title-line2"
        src={assetPaths.titleLine2()}
        alt="만나보세요!"
      />
    </header>
  );
}
