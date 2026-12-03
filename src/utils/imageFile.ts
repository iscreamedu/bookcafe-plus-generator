const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_DIMENSION = 800; // 저장 용량 절약을 위한 최대 변 길이

/** 가장자리 잘라내기 비율 (0~1). PPT의 srcRect(자르기) 값과 같은 의미 */
export interface CropRect {
  l: number;
  t: number;
  r: number;
  b: number;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * 이미지(JPG/PNG/WEBP)를 data URL로 변환.
 * - crop이 있으면 해당 영역만 남김 (PPT 그림 자르기 반영)
 * - 너무 큰 이미지는 비율을 유지한 채 축소
 * - JPG는 JPG로, 그 외(투명 배경 가능)는 PNG로 저장해 용량을 아낌
 */
export async function readCoverBlob(
  blob: Blob,
  crop: CropRect | null = null,
): Promise<string> {
  if (!ACCEPTED.includes(blob.type)) {
    throw new Error('JPG, PNG, WEBP 형식만 업로드할 수 있습니다.');
  }
  const original = await blobToDataUrl(blob);
  const hasCrop =
    !!crop && (crop.l > 0 || crop.t > 0 || crop.r > 0 || crop.b > 0);

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('이미지를 읽을 수 없습니다.'));
    el.src = original;
  });

  const srcX = hasCrop ? Math.round(img.width * crop!.l) : 0;
  const srcY = hasCrop ? Math.round(img.height * crop!.t) : 0;
  const srcW = hasCrop
    ? Math.max(1, Math.round(img.width * (1 - crop!.l - crop!.r)))
    : img.width;
  const srcH = hasCrop
    ? Math.max(1, Math.round(img.height * (1 - crop!.t - crop!.b)))
    : img.height;

  const scale = Math.min(1, MAX_DIMENSION / Math.max(srcW, srcH));
  if (scale >= 1 && !hasCrop) return original;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(srcW * scale));
  canvas.height = Math.max(1, Math.round(srcH * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return original;
  ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, canvas.width, canvas.height);
  return blob.type === 'image/jpeg'
    ? canvas.toDataURL('image/jpeg', 0.92)
    : canvas.toDataURL('image/png');
}

/** 표지 이미지 파일을 data URL로 변환 (형식 검사 + 축소) */
export function readCoverFile(file: File): Promise<string> {
  return readCoverBlob(file);
}

/** data URL 이미지의 원본 픽셀 크기 (해상도 점검용) */
export function getImageSize(src: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => reject(new Error('이미지를 읽을 수 없습니다.'));
    img.src = src;
  });
}
