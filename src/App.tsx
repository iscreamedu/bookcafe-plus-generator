import { useEffect, useRef, useState } from 'react';
import type { Book, PageData, SchoolType } from './types';
import { SCHOOL_LABEL } from './types';
import ControlPanel from './components/ControlPanel';
import Modal from './components/Modal';
import Preview, { PAGE_WIDTH } from './components/Preview';
import HelpDialog from './components/HelpDialog';
import TopBar from './components/TopBar';
import { MinusIcon, PlusIcon } from './components/icons';
import { loadInitialData, useAutoSave } from './hooks/useAutoSave';
import { useImporters } from './hooks/useImporters';
import { useNotices } from './hooks/useNotices';
import {
  buildImageBaseName,
  buildJsonBaseName,
  buildJsonString,
  buildExportZip,
  buildLocalFontCss,
  downloadBlob,
  measureExportHeight,
  renderJpegDataUrl,
  waitForAssets,
} from './utils/exportImage';
import { bookHasContent } from './utils/sampleData';

/** 미리보기 배율(%) — 20~100, 5% 단위, 접속 시 기본 50% */
const ZOOM_MIN = 20;
const ZOOM_MAX = 100;
const ZOOM_STEP = 5;
const ZOOM_DEFAULT = 50;

const ALL_TYPES: SchoolType[] = ['elementary', 'middle'];

const labelOf = (types: SchoolType[]) => types.map((t) => SCHOOL_LABEL[t]).join('·');

export default function App() {
  const [data, setData] = useState<PageData>(loadInitialData);
  const [zoom, setZoom] = useState<number>(ZOOM_DEFAULT);
  const [helpOpen, setHelpOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  /** 내보내기 중 화면 밖에서 렌더링할 유형 */
  const [exportTypes, setExportTypes] = useState<SchoolType[] | null>(null);
  /** 입력 데이터 없는 유형이 있을 때 확인 팝업 */
  const [confirm, setConfirm] = useState<{ types: SchoolType[]; missing: SchoolType[] } | null>(null);
  /** 미리보기 실제 저장 높이(px) */
  const [pageHeight, setPageHeight] = useState(0);

  const pageRef = useRef<HTMLDivElement>(null);
  const stageRefs = useRef<Partial<Record<SchoolType, HTMLDivElement | null>>>({});

  const saveStatus = useAutoSave(data);
  const { notices, notify, dismiss, clear } = useNotices();
  const importers = useImporters({ data, setData, notify });

  // 임시저장 용량 초과 안내
  useEffect(() => {
    if (saveStatus === 'error') {
      notify('warn', '임시저장 용량을 초과했습니다. 이미지 내보내기로 작업파일(JSON)을 백업해 주세요.');
    }
  }, [saveStatus, notify]);

  // 미리보기 크기 변화를 감지해 "실제 저장 크기" 표시 갱신
  useEffect(() => {
    const node = pageRef.current;
    if (!node) return;
    const measure = () => setPageHeight(measureExportHeight(node));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    return () => ro.disconnect();
  }, []);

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

  /** 이미지 내보내기: 초등 JPG + 중등 JPG + 작업파일(JSON) 3개를 한 번에 저장 */
  const runExport = async (types: SchoolType[]) => {
    setConfirm(null);
    setExporting(true);
    setExportTypes(types);
    try {
      // 설치 폰트 포함 (사용자 클릭 직후 호출해야 권한 창이 뜸)
      const fontCss = await buildLocalFontCss();
      // 화면 밖 렌더링이 반영되고 이미지·폰트가 준비될 때까지 대기
      await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
      const images: { name: string; dataUrl: string }[] = [];
      for (const t of types) {
        const node = stageRefs.current[t];
        if (!node) throw new Error(`${SCHOOL_LABEL[t]} 렌더링 노드를 찾을 수 없습니다.`);
        await waitForAssets(node);
        images.push({
          name: `${buildImageBaseName(data, t)}.jpg`,
          dataUrl: await renderJpegDataUrl(node, fontCss),
        });
      }
      const jsonName = `${buildJsonBaseName(data, types)}.json`;
      const zip = await buildExportZip(images, {
        name: jsonName,
        text: buildJsonString(data, types),
      });
      const zipName = `${buildJsonBaseName(data, types)}.zip`;
      downloadBlob(zip, zipName);
      notify(
        'info',
        `이미지 내보내기 완료: ${labelOf(types)} 이미지 ${types.length}장 + 작업파일(JSON) 1개를 ZIP(${zipName})으로 저장했습니다.`,
      );
    } catch (e) {
      console.error(e);
      notify('error', '이미지 내보내기에 실패했습니다. 다시 시도해 주세요.');
    } finally {
      setExportTypes(null);
      setExporting(false);
    }
  };

  /** 입력 데이터가 있는 유형만 저장. 없는 유형이 있으면 확인 팝업 */
  const handleExport = () => {
    const filled = ALL_TYPES.filter((t) => data.booksByType[t].some(bookHasContent));
    if (filled.length === 0) {
      notify('error', '저장할 입력 데이터가 없습니다. 초등 또는 중등 도서 정보를 입력해 주세요.');
      return;
    }
    const missing = ALL_TYPES.filter((t) => !filled.includes(t));
    if (missing.length > 0) {
      setConfirm({ types: filled, missing });
      return;
    }
    runExport(filled);
  };

  const setZoomClamped = (z: number) => setZoom(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z)));

  return (
    <div className="app">
      <TopBar
        onPpt={importers.openPpt}
        onImages={importers.openImages}
        onJson={importers.openJson}
        onExport={handleExport}
        busy={!!importers.busy}
        exporting={exporting}
        pptDone={importers.pptDone}
        imagesDone={importers.imagesDone}
        onHelp={() => setHelpOpen(true)}
      />
      {importers.inputs}

      <div className="layout">
        <ControlPanel
          data={data}
          onChange={(d) => {
            setData(d);
          }}
          onReset={importers.resetDone}
          notify={notify}
          notices={notices}
          onDismissNotice={dismiss}
          onClearNotices={clear}
          busy={importers.busy ?? (exporting ? '이미지를 만드는 중…' : null)}
        />

        <main className="stage">
          <div className="zoom" role="group" aria-label="미리보기 크기 조절">
            <button
              type="button"
              title="확대"
              aria-label="확대"
              disabled={zoom >= ZOOM_MAX}
              onClick={() => setZoomClamped(zoom + ZOOM_STEP)}
            >
              <PlusIcon size={18} />
            </button>
            <span>{zoom}%</span>
            <button
              type="button"
              title="축소"
              aria-label="축소"
              disabled={zoom <= ZOOM_MIN}
              onClick={() => setZoomClamped(zoom - ZOOM_STEP)}
            >
              <MinusIcon size={18} />
            </button>
          </div>

          <div className="pv-wrap" style={{ width: (PAGE_WIDTH * zoom) / 100 }}>
            <div className="pvhead">
              <span className="pvhead__title">미리보기</span>
              <span className="pvhead__size">
                실제 저장 크기 {PAGE_WIDTH} × {pageHeight || '…'}px
              </span>
            </div>
            <Preview
              ref={pageRef}
              data={data}
              zoom={zoom / 100}
              onUpdateBook={handleUpdateBook}
            />
          </div>
        </main>
      </div>

      {/* 내보내기용: 화면 밖에서 유형별 페이지를 원본 크기로 렌더링 */}
      {exportTypes && (
        <div className="export-stage" aria-hidden="true">
          {exportTypes.map((t) => (
            <Preview
              key={t}
              ref={(el) => {
                stageRefs.current[t] = el;
              }}
              data={{ ...data, schoolType: t }}
              zoom={1}
              onUpdateBook={() => {}}
            />
          ))}
        </div>
      )}

      {importers.dialogs}
      {helpOpen && <HelpDialog onClose={() => setHelpOpen(false)} />}

      {confirm && (
        <Modal
          title="이미지 내보내기"
          onClose={() => setConfirm(null)}
          footer={
            <>
              <button type="button" className="btn" onClick={() => setConfirm(null)}>
                취소
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => runExport(confirm.types)}
              >
                계속 저장
              </button>
            </>
          }
        >
          <p className="confirm-text">
            <b>{labelOf(confirm.missing)}</b> 입력 데이터가 없습니다.
            <br />
            계속 저장하면 입력 데이터가 있는 <b>{labelOf(confirm.types)}</b> 이미지 1장과{' '}
            {labelOf(confirm.types)} 내용만 담긴 작업파일(JSON)이 ZIP 파일 하나로 저장됩니다.
          </p>
        </Modal>
      )}
    </div>
  );
}
