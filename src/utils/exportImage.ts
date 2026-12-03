import JSZip from 'jszip';
import { toJpeg } from 'html-to-image';
import type { PageData, SchoolType } from '../types';
import { SCHOOL_LABEL } from '../types';
import { normalizePageData } from '../hooks/useAutoSave';
import { PAGE_WIDTH } from '../components/Preview';

const yymm = (data: PageData) =>
  `${String(data.year).slice(-2)}${String(data.month).padStart(2, '0')}`;

/** 이미지 파일명(확장자 제외) 예) [초등]홈런북카페플러스_신규도서_2512 */
export function buildImageBaseName(data: PageData, type: SchoolType): string {
  return `[${SCHOOL_LABEL[type]}]홈런북카페플러스_신규도서_${yymm(data)}`;
}

/**
 * 작업파일(JSON) 파일명(확장자 제외)
 * 초등·중등 모두 포함: [초중등]…, 한쪽만 포함: [초등]… / [중등]…
 */
export function buildJsonBaseName(data: PageData, types: SchoolType[]): string {
  const label = types.length > 1 ? '초중등' : SCHOOL_LABEL[types[0]];
  return `[${label}]홈런북카페플러스_신규도서_${yymm(data)}`;
}

/**
 * 작업 데이터(JSON 문자열).
 * 저장 대상으로 고른 유형의 도서만 담고, 현재 유형(schoolType)은 그중 하나로 맞춘다.
 * (불러올 때 빠진 유형은 빈 입력폼으로 채워진다)
 */
export function buildJsonString(data: PageData, types: SchoolType[]): string {
  const booksByType: Partial<PageData['booksByType']> = {};
  types.forEach((t) => {
    booksByType[t] = data.booksByType[t];
  });
  const out = {
    ...data,
    schoolType: types.includes(data.schoolType) ? data.schoolType : types[0],
    booksByType,
  };
  return JSON.stringify(out, null, 2);
}

/** 페이지 노드 안의 이미지가 모두 로드될 때까지 대기 */
export async function waitForAssets(node: HTMLElement): Promise<void> {
  await document.fonts?.ready;
  const imgs = Array.from(node.querySelectorAll('img'));
  await Promise.all(
    imgs.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            img.addEventListener('load', () => resolve(), { once: true });
            img.addEventListener('error', () => resolve(), { once: true });
          }),
    ),
  );
}

/** 화면상 비율로 환산한 실제 저장 높이(px). 줌 배율과 무관하게 가로 1920 기준. */
export function measureExportHeight(node: HTMLElement): number {
  const rect = node.getBoundingClientRect();
  if (!rect.width) return 0;
  return Math.round(rect.height / (rect.width / PAGE_WIDTH));
}

/**
 * 페이지 노드(헤더~푸터 전체)를 JPG로 렌더링해 data URL로 반환.
 * 줌 배율과 무관하게 항상 PSD 원본 크기(가로 1920px)로 출력합니다.
 */
export async function renderJpegDataUrl(
  node: HTMLElement,
  fontEmbedCSS?: string,
): Promise<string> {
  // 넘침 경고 표시(빨간 점선 등)를 출력물에서 제거
  node.classList.add('is-exporting');
  try {
    // 출력 크기는 요소 측정값(offsetWidth 등)을 쓰지 않는다.
    // 페이지 레이아웃 폭은 항상 1920px 고정이므로, 화면상 비율로 높이만 역산한다.
    const exportHeight = measureExportHeight(node);

    // 주의: backgroundColor 옵션을 주면 페이지 자체 배경색(민트)을 덮어쓴다
    return await toJpeg(node, {
      quality: 0.95,
      pixelRatio: 1,
      ...(fontEmbedCSS ? { fontEmbedCSS } : {}),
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

export interface DownloadItem {
  name: string;
  href: string;
}

/**
 * 여러 파일을 간격을 두고 차례로 다운로드.
 * (브라우저가 연속 다운로드를 막지 않도록 짧은 간격을 둔다)
 */
export async function downloadSequentially(items: DownloadItem[], gapMs = 450): Promise<void> {
  for (let i = 0; i < items.length; i++) {
    const link = document.createElement('a');
    link.download = items[i].name;
    link.href = items[i].href;
    link.click();
    if (i < items.length - 1) await new Promise((r) => window.setTimeout(r, gapMs));
  }
}

/** JSON 문자열 → 다운로드용 blob URL */
export function jsonToUrl(json: string): string {
  return URL.createObjectURL(new Blob([json], { type: 'application/json' }));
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

/** 이미지(JPG dataURL)들과 작업파일(JSON)을 하나의 ZIP Blob으로 묶는다. */
export async function buildExportZip(
  images: { name: string; dataUrl: string }[],
  json: { name: string; text: string },
): Promise<Blob> {
  const zip = new JSZip();
  images.forEach((img) => {
    zip.file(img.name, img.dataUrl.slice(img.dataUrl.indexOf(',') + 1), { base64: true });
  });
  zip.file(json.name, json.text);
  return zip.generateAsync({ type: 'blob', compression: 'STORE' });
}

/** Blob 하나를 지정 파일명으로 저장 */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** 사용 폰트 묶음(ZIP)을 내려받는다. (용량이 커서 클릭 시에만 불러옴) */
export async function downloadFontPack(): Promise<void> {
  const { default: b64 } = await import('../data/fontPack');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  downloadBlob(new Blob([bytes], { type: 'application/zip' }), '북카페플러스_사용폰트.zip');
}

/* ── 설치된 폰트를 이미지 저장에 포함 ─────────────────────────
 * 이미지는 SVG로 그려지는데, 이 안에서는 페이지의 @font-face(local) 별칭이 통하지 않아
 * 설치 폰트가 적용되지 않을 수 있다. Chrome의 '로컬 폰트 접근'으로 설치된 폰트 파일을
 * 읽어 별칭(@font-face)으로 직접 포함시킨다. (처음 한 번 권한 허용 필요 · 폰트는 PC 밖으로 나가지 않음)
 */
const LOCAL_FONTS: { family: string; weight: number; ps: string[] }[] = [
  { family: 'NanumSquareNeoBold', weight: 400, ps: ['NanumSquareNeoTTF-cBd'] },
  { family: 'NanumSquareNeoExtraBold', weight: 400, ps: ['NanumSquareNeoTTF-dEb'] },
  { family: 'Jua', weight: 400, ps: ['Jua-Regular', 'Jua'] },
  { family: 'Vitamin', weight: 400, ps: ['KoreanBTM-R'] },
];

let fontCssCache: string | undefined;

const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

export async function buildLocalFontCss(): Promise<string | undefined> {
  if (fontCssCache) return fontCssCache;
  const query = (window as unknown as {
    queryLocalFonts?: (o?: { postscriptNames?: string[] }) => Promise<
      { postscriptName: string; blob: () => Promise<Blob> }[]
    >;
  }).queryLocalFonts;
  if (!query) return undefined;
  try {
    const faces = await query.call(window, {
      postscriptNames: LOCAL_FONTS.flatMap((f) => f.ps),
    });
    let css = '';
    for (const f of LOCAL_FONTS) {
      const face = faces.find((x) => f.ps.includes(x.postscriptName));
      if (!face) continue;
      const url = await blobToDataUrl(await face.blob());
      css += `@font-face{font-family:'${f.family}';font-weight:${f.weight};src:url(${url});}\n`;
    }
    if (css) fontCssCache = css;
    return css || undefined;
  } catch (e) {
    console.warn('로컬 폰트 접근 불가 → 시스템 폰트 이름으로 대체', e);
    return undefined;
  }
}
