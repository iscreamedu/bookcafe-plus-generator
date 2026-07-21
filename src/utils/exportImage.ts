import { toJpeg } from 'html-to-image';
import type { PageData } from '../types';
import { SCHOOL_LABEL } from '../types';
import { normalizePageData } from '../hooks/useAutoSave';
import { PAGE_WIDTH } from '../components/Preview';

/**
 * 파일명 자동 생성
 * 예) [초등]홈런북카페플러스_신규도서_2511.jpg
 */
export function buildFileName(data: PageData): string {
  const yy = String(data.year).slice(-2);
  const mm = String(data.month).padStart(2, '0');
  return `[${SCHOOL_LABEL[data.schoolType]}]홈런북카페플러스_신규도서_${yy}${mm}.jpg`;
}

/**
 * 미리보기 노드(헤더~푸터 전체)를 JPG 1장으로 저장.
 * 줌 배율과 무관하게 항상 PSD 원본 크기(가로 1920px)로 출력합니다.
 */
export async function exportAsJpeg(node: HTMLElement, data: PageData): Promise<void> {
  // 넘침 경고 표시(빨간 점선 등)를 출력물에서 제거
  node.classList.add('is-exporting');
  try {
    await doExport(node, data);
  } finally {
    node.classList.remove('is-exporting');
  }
}

async function doExport(node: HTMLElement, data: PageData): Promise<void> {
  // 출력 크기는 요소 측정값(offsetWidth 등)을 쓰지 않는다.
  // 브라우저에 따라 미리보기 줌 배율이 측정값에 섞여 들어와
  // 1920이 아닌 크기(예: 1337)로 출력되는 문제가 있었음.
  // 페이지 레이아웃 폭은 항상 1920px 고정이므로, 화면상 비율로 높이만 역산한다.
  const rect = node.getBoundingClientRect();
  const zoomScale = rect.width / PAGE_WIDTH;
  const exportHeight = Math.round(rect.height / zoomScale);

  // 주의: backgroundColor 옵션을 주면 페이지 자체 배경색(민트)을 덮어쓴다
  const dataUrl = await toJpeg(node, {
    quality: 0.95,
    pixelRatio: 1,
    width: PAGE_WIDTH,
    height: exportHeight,
    // 경고 배지 등 화면 전용 요소는 출력에서 제외
    filter: (el) =>
      !(el instanceof HTMLElement && el.classList.contains('export-exclude')),
  });

  const link = document.createElement('a');
  link.download = buildFileName(data);
  link.href = dataUrl;
  link.click();
}

/** 현재 데이터를 JSON 파일로 다운로드 */
export function exportJson(data: PageData): void {
  const yy = String(data.year).slice(-2);
  const mm = String(data.month).padStart(2, '0');
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json',
  });
  const link = document.createElement('a');
  link.download = `[${SCHOOL_LABEL[data.schoolType]}]홈런북카페플러스_신규도서_${yy}${mm}.json`;
  link.href = URL.createObjectURL(blob);
  link.click();
  URL.revokeObjectURL(link.href);
}

/** JSON 파일을 읽어 PageData로 파싱 */
export function importJson(file: File): Promise<PageData> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Record<string, unknown>;
        if (!parsed || !(parsed.booksByType || Array.isArray(parsed.books))) {
          throw new Error('올바른 데이터 형식이 아닙니다.');
        }
        resolve(normalizePageData(parsed));
      } catch (e) {
        reject(e);
      }
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}
