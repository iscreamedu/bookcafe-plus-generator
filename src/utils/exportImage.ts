import { toJpeg } from 'html-to-image';
import JSZip from 'jszip';
import type { PageData } from '../types';
import { SCHOOL_LABEL } from '../types';
import { normalizePageData } from '../hooks/useAutoSave';
import { PAGE_WIDTH } from '../components/Preview';

/**
 * 파일명(확장자 제외) 자동 생성
 * 예) [초등]홈런북카페플러스_신규도서_2511
 */
export function buildBaseName(data: PageData): string {
  const yy = String(data.year).slice(-2);
  const mm = String(data.month).padStart(2, '0');
  return `[${SCHOOL_LABEL[data.schoolType]}]홈런북카페플러스_신규도서_${yy}${mm}`;
}

/** 예) [초등]홈런북카페플러스_신규도서_2511.jpg */
export function buildFileName(data: PageData): string {
  return `${buildBaseName(data)}.jpg`;
}

/**
 * 미리보기 노드(헤더~푸터 전체)를 JPG로 렌더링해 data URL로 반환.
 * 줌 배율과 무관하게 항상 PSD 원본 크기(가로 1920px)로 출력합니다.
 */
async function renderJpegDataUrl(node: HTMLElement): Promise<string> {
  // 넘침 경고 표시(빨간 점선 등)를 출력물에서 제거
  node.classList.add('is-exporting');
  try {
    // 출력 크기는 요소 측정값(offsetWidth 등)을 쓰지 않는다.
    // 브라우저에 따라 미리보기 줌 배율이 측정값에 섞여 들어와
    // 1920이 아닌 크기(예: 1337)로 출력되는 문제가 있었음.
    // 페이지 레이아웃 폭은 항상 1920px 고정이므로, 화면상 비율로 높이만 역산한다.
    const rect = node.getBoundingClientRect();
    const zoomScale = rect.width / PAGE_WIDTH;
    const exportHeight = Math.round(rect.height / zoomScale);

    // 주의: backgroundColor 옵션을 주면 페이지 자체 배경색(민트)을 덮어쓴다
    return await toJpeg(node, {
      quality: 0.95,
      pixelRatio: 1,
      width: PAGE_WIDTH,
      height: exportHeight,
      // 경고 배지 등 화면 전용 요소는 출력에서 제외
      filter: (el) =>
        !(el instanceof HTMLElement && el.classList.contains('export-exclude')),
    });
  } finally {
    node.classList.remove('is-exporting');
  }
}

function downloadHref(href: string, fileName: string) {
  const link = document.createElement('a');
  link.download = fileName;
  link.href = href;
  link.click();
}

/** 미리보기 전체를 JPG 1장으로 저장 */
export async function exportAsJpeg(node: HTMLElement, data: PageData): Promise<void> {
  downloadHref(await renderJpegDataUrl(node), buildFileName(data));
}

/** 작업 데이터(JSON 문자열) */
export function buildJsonString(data: PageData): string {
  return JSON.stringify(data, null, 2);
}

/**
 * 최종 산출물 이미지(JPG) + 작업 데이터(JSON)를 ZIP 1개로 저장.
 * 예) [초등]홈런북카페플러스_신규도서_2512.zip
 *      ├─ [초등]홈런북카페플러스_신규도서_2512.jpg
 *      └─ [초등]홈런북카페플러스_신규도서_2512.json
 */
export async function exportAsZip(node: HTMLElement, data: PageData): Promise<void> {
  const base = buildBaseName(data);
  const dataUrl = await renderJpegDataUrl(node);

  const zip = new JSZip();
  zip.file(`${base}.jpg`, dataUrl.slice(dataUrl.indexOf(',') + 1), { base64: true });
  zip.file(`${base}.json`, buildJsonString(data));

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  const url = URL.createObjectURL(blob);
  downloadHref(url, `${base}.zip`);
  // 다운로드 시작 후 해제
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** 현재 데이터를 JSON 파일로 다운로드 */
export function exportJson(data: PageData): void {
  const blob = new Blob([buildJsonString(data)], {
    type: 'application/json',
  });
  const link = document.createElement('a');
  link.download = `${buildBaseName(data)}.json`;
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
