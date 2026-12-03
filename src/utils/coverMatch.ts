/**
 * 원본 표지 이미지 일괄 추가 — 파일명 ↔ 도서 자동 매칭.
 *
 * 우선순위
 *  1) 파일명에 도서 제목이 들어 있으면 그 도서 ("보물섬 1.jpg" → "보물섬 1")
 *  2) 파일명이 숫자로 시작하면 그 순서의 도서 ("03_표지.jpg" → 3번째 도서)
 *  3) 남은 파일은 파일명 순서대로, 아직 표지가 배정되지 않은 도서에 차례로
 * 화면에서 사용자가 확인·수정할 수 있으므로 "그럴듯한 초안"을 만드는 것이 목적입니다.
 */

export interface MatchBook {
  id: string;
  title: string;
}

/** 비교용 정규화: 확장자·기호·공백 제거, 소문자, 숫자 앞 0 제거 */
export function normalizeName(s: string): string {
  return s
    .replace(/\.[^./\\]+$/, '')
    .toLowerCase()
    .replace(/원본|표지|cover|final|최종|copy|복사본/g, '')
    .replace(/[^0-9a-z가-힣]/g, '')
    .replace(/0+(\d)/g, '$1');
}

const collator = new Intl.Collator('ko', { numeric: true, sensitivity: 'base' });
export const naturalCompare = (a: string, b: string) => collator.compare(a, b);

/** 파일 i에 배정할 도서 id (없으면 null) 배열을 반환 */
export function autoAssign(books: MatchBook[], fileNames: string[]): (string | null)[] {
  const result: (string | null)[] = fileNames.map(() => null);
  const used = new Set<string>();
  const normFiles = fileNames.map(normalizeName);
  const normTitles = books.map((b) => normalizeName(b.title));

  // 1) 제목 일치 — 점수가 높은(긴) 일치부터 확정
  const candidates: { file: number; book: number; score: number }[] = [];
  normFiles.forEach((nf, fi) => {
    normTitles.forEach((nt, bi) => {
      if (nt.length < 2 || nf.length < 2) return;
      if (nf.includes(nt)) candidates.push({ file: fi, book: bi, score: nt.length });
      else if (nt.includes(nf)) candidates.push({ file: fi, book: bi, score: nf.length * 0.9 });
    });
  });
  candidates.sort((a, b) => b.score - a.score);
  for (const c of candidates) {
    if (result[c.file] || used.has(books[c.book].id)) continue;
    result[c.file] = books[c.book].id;
    used.add(books[c.book].id);
  }

  // 2) 파일명 앞의 번호 ("01_", "2 ", "3.")
  fileNames.forEach((name, fi) => {
    if (result[fi]) return;
    const m = name.match(/^\s*0*(\d{1,3})(?!\d)/);
    if (!m) return;
    const book = books[Number(m[1]) - 1];
    if (book && !used.has(book.id)) {
      result[fi] = book.id;
      used.add(book.id);
    }
  });

  // 3) 남은 파일 → 이름순, 남은 도서 → 순서대로
  const restFiles = fileNames
    .map((name, fi) => ({ name, fi }))
    .filter(({ fi }) => !result[fi])
    .sort((a, b) => naturalCompare(a.name, b.name));
  const restBooks = books.filter((b) => !used.has(b.id));
  restFiles.forEach(({ fi }, i) => {
    if (restBooks[i]) result[fi] = restBooks[i].id;
  });

  return result;
}
