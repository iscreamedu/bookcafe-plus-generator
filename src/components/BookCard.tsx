import { useEffect, useRef, useState } from 'react';
import type { Book } from '../types';
import { DEFAULT_COVER_TRANSFORM } from '../types';
import { useOverflow } from '../hooks/useOverflow';
import { assetPaths } from '../utils/assets';

/** 표지 고정 프레임 크기 (모든 도서 공통, PSD cover 영역) */
const FRAME_W = 243;
const FRAME_H = 333;

interface Props {
  book: Book;
  /** 미리보기에서 표지 드래그/앵커 조작 시 호출 (없으면 조작 비활성) */
  onUpdate?: (patch: Partial<Book>) => void;
}

/** 도서 카드 1장 (843x732): 카테고리 리본 + 표지 + 제목 필 + 소개 문구 */
export default function BookCard({ book, onUpdate }: Props) {
  const titleRef = useRef<HTMLDivElement>(null);
  const descRef = useRef<HTMLParagraphElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const titleOverflow = useOverflow(titleRef, [book.title]);
  const descOverflow = useOverflow(descRef, [book.description]);

  /** 카테고리 텍스트가 리본 영역을 넘는지 (flex 중앙정렬이라 별도 측정) */
  const ribbonBoxRef = useRef<HTMLSpanElement>(null);
  const ribbonTextRef = useRef<HTMLSpanElement>(null);
  const [ribbonOverflow, setRibbonOverflow] = useState(false);
  useEffect(() => {
    const box = ribbonBoxRef.current;
    const text = ribbonTextRef.current;
    if (!box || !text) return;
    const check = () =>
      setRibbonOverflow(
        text.scrollWidth > box.clientWidth + 1 ||
          text.scrollHeight > box.clientHeight + 1,
      );
    check();
    document.fonts?.ready.then(check).catch(() => {});
  }, [book.category]);

  /** 업로드 이미지의 원본 비율 (로드 후 결정) */
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);

  const t = book.coverTransform ?? DEFAULT_COVER_TRANSFORM;

  /** 원본 비율을 유지한 채 프레임에 맞춘 기본 크기 (contain) */
  const baseSize = (() => {
    if (!natural) return { w: FRAME_W, h: FRAME_H };
    const imgRatio = natural.w / natural.h;
    return imgRatio > FRAME_W / FRAME_H
      ? { w: FRAME_W, h: FRAME_W / imgRatio }
      : { w: FRAME_H * imgRatio, h: FRAME_H };
  })();

  /** 미리보기 줌 배율 (화면 px → 페이지 px 변환용) */
  const zoomScale = () =>
    frameRef.current ? frameRef.current.getBoundingClientRect().width / FRAME_W : 1;

  /** 표지 드래그 → 위치 이동 */
  const beginMove = (e: React.PointerEvent) => {
    if (!onUpdate || !book.cover) return;
    e.preventDefault();
    const start = { px: e.clientX, py: e.clientY, x: t.x, y: t.y };
    const z = zoomScale();
    const onMove = (ev: PointerEvent) => {
      onUpdate({
        coverTransform: {
          ...t,
          x: Math.round(start.x + (ev.clientX - start.px) / z),
          y: Math.round(start.y + (ev.clientY - start.py) / z),
        },
      });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  /** 모서리 앵커 드래그 → 크기 조절 (프레임 중심 기준) */
  const beginScale = (e: React.PointerEvent) => {
    if (!onUpdate || !frameRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = frameRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const startDist = Math.hypot(e.clientX - cx, e.clientY - cy) || 1;
    const startScale = t.scale;
    const onMove = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - cx, ev.clientY - cy);
      const scale = Math.min(5, Math.max(0.2, (startScale * dist) / startDist));
      onUpdate({ coverTransform: { ...t, scale: Math.round(scale * 1000) / 1000 } });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div className="pv-card" data-book-id={book.id}>
      <img className="pv-card__bg" src={assetPaths.cardBox()} alt="" />
      <div className="pv-card__ribbon">
        <img src={assetPaths.categoryLabel()} alt="" />
        <span
          ref={ribbonBoxRef}
          className={`pv-card__ribbon-text${ribbonOverflow ? ' is-overflow' : ''}`}
        >
          <span ref={ribbonTextRef}>{book.category}</span>
        </span>
      </div>

      <div className="pv-card__cover">
        {book.cover ? (
          <div
            ref={frameRef}
            className={`pv-card__cover-frame${onUpdate ? ' is-editable' : ''}`}
            onPointerDown={beginMove}
          >
            <img
              src={book.cover}
              alt={book.title}
              draggable={false}
              onLoad={(e) =>
                setNatural({
                  w: e.currentTarget.naturalWidth,
                  h: e.currentTarget.naturalHeight,
                })
              }
              style={{
                width: baseSize.w,
                height: baseSize.h,
                transform: `translate(-50%, -50%) translate(${t.x}px, ${t.y}px) scale(${t.scale})`,
              }}
            />
            <span className="pv-card__cover-stroke" />
          </div>
        ) : (
          <div className="pv-card__cover-placeholder">표지 이미지</div>
        )}
        {book.cover && onUpdate && (
          <div className="pv-cover-handles export-exclude">
            <span className="pv-cover-handle tl" onPointerDown={beginScale} />
            <span className="pv-cover-handle tr" onPointerDown={beginScale} />
            <span className="pv-cover-handle bl" onPointerDown={beginScale} />
            <span className="pv-cover-handle br" onPointerDown={beginScale} />
          </div>
        )}
      </div>

      <div
        ref={titleRef}
        className={`pv-card__title${titleOverflow ? ' is-overflow' : ''}`}
      >
        {book.title || '도서 제목'}
      </div>

      <p
        ref={descRef}
        className={`pv-card__desc${descOverflow ? ' is-overflow' : ''}`}
      >
        {book.description || '소개 문구를 입력해 주세요.'}
      </p>

      {(titleOverflow || descOverflow || ribbonOverflow) && (
        <div className="pv-card__warn export-exclude" title="텍스트가 영역을 넘었습니다">
          ⚠ 텍스트 넘침
        </div>
      )}
    </div>
  );
}
