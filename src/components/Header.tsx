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
 *
 * 타이틀 1행은 숫자 낱자(title/0.png ~ 9.png)를 권수에 맞게 조합하고
 * 뒤에 "권의 신규 도서를" 아트(title/권의 신규도서를.png)를 붙입니다.
 * 이미지를 불러오지 못하면 텍스트로 자동 대체됩니다.
 */
export default function Header({ schoolType, year, month, bookCount }: Props) {
  const [imgOk, setImgOk] = useState(true);

  // 권수가 바뀌면 이미지 조합부터 다시 시도
  useEffect(() => setImgOk(true), [bookCount]);

  // schoolType은 CSS(.pv-page--*) 스코프로 에셋이 결정되므로 여기선 미사용
  void schoolType;

  const digits = String(bookCount).split('');

  return (
    <header className="pv-header">
      <div className="pv-header__badge">
        <span>{year}년</span>
        <span className="pv-header__badge-spark" />
        <span>{month}월</span>
      </div>

      <div className="pv-header__title-line1">
        {imgOk ? (
          <span
            className="pv-header__count-compose"
            aria-label={`${bookCount}권의 신규 도서를`}
          >
            {digits.map((d, i) => (
              <img
                key={`${d}-${i}`}
                src={assetPaths.titleDigit(d)}
                alt={d}
                onError={() => setImgOk(false)}
              />
            ))}
            <img
              className="pv-header__count-suffix"
              src={assetPaths.titleSuffix()}
              alt="권의 신규 도서를"
              onError={() => setImgOk(false)}
            />
          </span>
        ) : (
          <span className="pv-header__count-text">
            <span className="c-point">{bookCount}권</span>
            <span className="c-sub">의</span>
            <span className="c-point"> 신규 도서</span>
            <span className="c-sub">를</span>
          </span>
        )}
      </div>

      <img
        className="pv-header__title-line2"
        src={assetPaths.titleLine2()}
        alt="만나보세요!"
      />
    </header>
  );
}
