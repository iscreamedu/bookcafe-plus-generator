const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_DIMENSION = 800; // localStorage 용량 절약을 위한 최대 변 길이

/**
 * 표지 이미지 파일(JPG/PNG/WEBP)을 data URL로 변환.
 * 너무 큰 이미지는 비율을 유지한 채 축소합니다.
 */
export function readCoverFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!ACCEPTED.includes(file.type)) {
      reject(new Error('JPG, PNG, WEBP 형식만 업로드할 수 있습니다.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
        if (scale >= 1) {
          resolve(String(reader.result));
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        // 투명 배경(PNG/WEBP) 보존을 위해 PNG로 저장
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('이미지를 읽을 수 없습니다.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
