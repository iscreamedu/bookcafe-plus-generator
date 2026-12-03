import { useRef, useState } from 'react';
import type { Book, PageData } from './types';
import ControlPanel from './components/ControlPanel';
import Preview from './components/Preview';
import { loadInitialData, useAutoSave } from './hooks/useAutoSave';
import { exportAsJpeg, exportAsZip } from './utils/exportImage';

const ZOOM_LEVELS = [0.25, 0.5, 0.75, 1] as const;

export default function App() {
  const [data, setData] = useState<PageData>(loadInitialData);
  const [zoom, setZoom] = useState<number>(0.5);
  const [exporting, setExporting] = useState(false);
  const pageRef = useRef<HTMLDivElement>(null);
  const saveStatus = useAutoSave(data);

  /** 미리보기에서 표지 드래그/앵커 조작 시 현재 유형의 도서 갱신 */
  const handleUpdateBook = (id: string, patch: Partial<Book>) =>
    setData((d) => ({
      ...d,
      booksByType: {
        ...d.booksByType,
        [d.schoolType]: d.booksByType[d.schoolType].map((b) =>
          b.id === id ? { ...b, ...patch } : b,
        ),
      },
    }));

  /** 저장 공통 처리: 내보내기 중 표시 + 실패 안내 */
  const runExport = async (
    job: (node: HTMLDivElement, d: PageData) => Promise<void>,
    failMessage: string,
  ) => {
    if (!pageRef.current) return;
    setExporting(true);
    try {
      await job(pageRef.current, data);
    } catch (e) {
      alert(failMessage);
      console.error(e);
    } finally {
      setExporting(false);
    }
  };

  const handleExportJpeg = () =>
    runExport(exportAsJpeg, '이미지 저장에 실패했습니다. 다시 시도해 주세요.');

  /** 최종 이미지(JPG) + 작업 데이터(JSON)를 ZIP 하나로 저장 */
  const handleExportZip = () =>
    runExport(exportAsZip, 'ZIP 저장에 실패했습니다. 다시 시도해 주세요.');

  return (
    <div className="app">
      <ControlPanel
        data={data}
        onChange={setData}
        onExportZip={handleExportZip}
        onExportJpeg={handleExportJpeg}
        exporting={exporting}
        saveStatus={saveStatus}
      />

      <main className="stage">
        <div className="stage__toolbar">
          <span className="stage__label">미리보기</span>
          <div className="zoom-buttons">
            {ZOOM_LEVELS.map((z) => (
              <button
                key={z}
                type="button"
                className={zoom === z ? 'is-active' : ''}
                onClick={() => setZoom(z)}
              >
                {z * 100}%
              </button>
            ))}
          </div>
        </div>
        <div className="stage__scroll">
          <Preview
            ref={pageRef}
            data={data}
            zoom={zoom}
            onUpdateBook={handleUpdateBook}
          />
        </div>
      </main>
    </div>
  );
}
