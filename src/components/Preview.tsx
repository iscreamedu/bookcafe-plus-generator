import { forwardRef } from 'react';
import type { Book, PageData } from '../types';
import Header from './Header';
import BookGrid from './BookGrid';
import Footer from './Footer';

interface Props {
  data: PageData;
  zoom: number; // 0.25 | 0.5 | 0.75 | 1
  /** 미리보기에서 표지 드래그/앵커 조작 시 도서 갱신 */
  onUpdateBook: (id: string, patch: Partial<Book>) => void;
}

export const PAGE_WIDTH = 1920; // PSD 원본 폭

/**
 * 실시간 미리보기. ref는 JPG 저장 대상 노드(.pv-page)에 연결됩니다.
 * 줌은 바깥 래퍼에만 적용되어 저장 결과에는 영향을 주지 않습니다.
 */
const Preview = forwardRef<HTMLDivElement, Props>(
  ({ data, zoom, onUpdateBook }, ref) => {
    // CSS zoom은 transform과 달리 레이아웃 크기도 함께 줄어 스크롤이 자연스럽다
    return (
      <div className="pv-zoom" style={{ zoom }}>
        <div className={`pv-page pv-page--${data.schoolType}`} ref={ref}>
          <Header
            schoolType={data.schoolType}
            year={data.year}
            month={data.month}
            bookCount={data.booksByType[data.schoolType].length}
          />
          <BookGrid
            books={data.booksByType[data.schoolType]}
            onUpdateBook={onUpdateBook}
          />
          <Footer />
        </div>
      </div>
    );
  },
);

Preview.displayName = 'Preview';
export default Preview;
