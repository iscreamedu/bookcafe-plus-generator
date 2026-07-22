# 홈런 북카페 플러스 · 신규 도서 소개 페이지 생성기

매달 제작하는 초등/중등 신규 도서 소개 페이지를 웹에서 직접 만들 수 있는 내부용 툴입니다.
좌측 패널에 정보를 입력하면 우측에 실시간 미리보기가 표시되고, 완성본을 **JPG 1장**으로 저장할 수 있습니다.

## 실행 방법

```bash
npm install
npm run dev     # http://localhost:5173
npm run build   # 배포용 빌드 (dist/)
```

별도의 서버는 필요 없습니다. `npm run build` 후 `dist/` 폴더를 정적 호스팅에 올리면 됩니다.

## 사용 방법

1. **기본 설정** — 유형(초등/중등), 연도, 월, 권수(2~12권)를 선택합니다.
2. **도서 입력** — 권수에 맞게 입력폼이 자동 생성됩니다.
   - 카테고리(직접 입력 — 라벨 리본에 표시), 표지 이미지(JPG/PNG/WEBP), 제목, 소개 문구
   - 각 도서는 ▲▼(순서 변경) / 복제 / 삭제가 가능합니다.
   - 소개 문구의 줄바꿈은 미리보기와 출력 이미지에 그대로 반영됩니다.
   - 텍스트가 카드 영역을 넘으면 미리보기에 빨간 점선과 `⚠ 텍스트 넘침` 경고가 표시됩니다.
     (경고 표시는 JPG 저장 시 자동으로 제외됩니다.)
3. **홀수 권수** — 마지막 빈 칸에 캐릭터+말풍선 통이미지가 자동 배치됩니다.
   (말풍선 문구는 이미지에 포함 — 변경하려면 `public/assets/*/odd-figure.png` 교체)
4. **미리보기** — 25% / 50% / 75% / 100% 확대·축소를 지원합니다. 줌은 저장 결과에 영향을 주지 않습니다.
5. **JPG로 저장** — 헤더부터 푸터까지 전체를 **가로 1920px** 세로형 JPG 1장으로 저장합니다.
   (12권 기준 1920×5805)
   파일명은 자동 생성됩니다. 예: `[초등]홈런북카페플러스_신규도서_2511.jpg`

## 데이터 저장

- 입력 내용은 **localStorage에 자동 임시저장**되어 새로고침해도 유지됩니다.
- **JSON 내보내기/불러오기**로 작업 내용을 파일로 백업·공유할 수 있습니다.
- 표지 이미지를 많이 넣어 localStorage 용량(약 5MB)을 초과하면 패널에 경고가 표시됩니다.
  이 경우 JSON 내보내기로 백업해 주세요. (표지는 업로드 시 최대 800px로 자동 축소됩니다.)

## 디자인 에셋 (PSD 원본에서 추출)

디자인은 원본 PSD(`psd/` 폴더, 1920×5889)에서 **레이어를 직접 추출**해 반영했습니다.
모든 수치(카드 843×732, 간격 38/76, 여백 98, 폰트 크기 등)는 PSD 값 그대로입니다.

이미지 에셋은 코드와 분리되어 `public/assets/`에 있으며,
**같은 파일명으로 교체하기만 하면** 코드 수정 없이 바로 반영됩니다.

```
public/assets/
├── elementary/  ─┐             # 초등(뚜루) / 중등(포포) — 파일명 동일
├── middle/      ─┘
│   ├── visual.png              # 헤더 통이미지(배경+캐릭터+책, 1920×680)
│   ├── odd-figure.png          # 홀수 권 캐릭터+말풍선 통이미지 (문구 포함)
│   ├── footer.png              # 푸터 통이미지(캐릭터+문구, 1920×196)
│   ├── badge-bg.png            # 연도·월 배지 배경
│   ├── badge-spark.png         # 배지 반짝이
│   └── title-pill.png          # 제목 초록 필(743×67)
├── common/
│   ├── card-box.png            # 카드 배경(book area, 스트록 포함 856×746)
│   └── label-blank.png         # 카테고리 라벨 리본 (빈 이미지, 143×167 — 문구는 CSS로 얹음)
└── title/                      # 헤더 타이틀 아트 (높이 132px 기준)
    ├── 0.png ~ 9.png            # 숫자 낱자 — 권수에 맞게 자동 조합 (예: 12권 → 1+2)
    ├── 권의 신규도서를.png        # 숫자 뒤에 붙는 "권의 신규 도서를" 아트
    └── 만나보세요.png             # "만나보세요!" (2행)
```

헤더의 "N권의 신규 도서를"은 숫자 낱자를 권수에 맞게 조합해 표시하므로
권수별 완성본을 따로 만들 필요가 없습니다. (이미지를 불러오지 못하면 텍스트로 자동 대체)
낱자 겹침 정도는 [src/styles/preview.css](src/styles/preview.css)의 `--glyph-overlap` 값으로 조정합니다.

카테고리는 입력 패널에서 **직접 입력**하며, 빈 라벨 리본(`label-blank.png`) 위에 입력한 문구가 얹혀 표시됩니다.
문구 스타일(a비타민 34px / #66340c / 흰색 4px 외곽선 40%)은 [src/styles/preview.css](src/styles/preview.css)의 `.pv-card__ribbon-text`에서 조정합니다.

> 헤더 비주얼·홀수 권 캐릭터·푸터는 디자이너가 준 **통이미지**를 그대로 사용합니다.
> 말풍선 문구는 통이미지에 포함되어 있으므로, 문구를 바꾸려면 `odd-figure.png`를 교체하세요.

- 초등/중등 색상(배경·리본 글자·푸터 등)은 [src/styles/preview.css](src/styles/preview.css)의
  `.pv-page--elementary` / `.pv-page--middle` CSS 변수에서 변경할 수 있습니다.

## 서체

`public/fonts/`에 동봉 (오프라인에서도 동작):

| 용도 | 원본 PSD 서체 | 적용 서체 |
|---|---|---|
| 카드 제목 | 나눔스퀘어 네오 ExtraBold | 동일 (NanumSquareNeoTTF-dEb) |
| 소개 문구 | 나눔스퀘어 네오 Bold | 동일 (NanumSquareNeoTTF-cBd) |
| 카테고리 라벨 | a비타민 | 동일 (Vitamin.ttf) |
| 헤더 배지·말풍선·푸터 | KoreanBTM 등 (유료) | **Jua로 대체** |

유료 서체 파일을 보유하고 있다면 `public/fonts/`에 넣고
[src/styles/fonts.css](src/styles/fonts.css)의 Jua 부분만 바꾸면 됩니다.

## 프로젝트 구조

```
src/
├── components/
│   ├── ControlPanel.tsx   # 좌측 입력 패널
│   ├── Preview.tsx        # 우측 미리보기 (줌 래퍼 + 저장 대상 노드)
│   ├── Header.tsx         # 배지 + 타이틀 + 캐릭터
│   ├── BookGrid.tsx       # 2열 카드 그리드
│   ├── BookCard.tsx       # 도서 카드 (리본/표지/제목/소개)
│   ├── OddCharacter.tsx   # 홀수 권 캐릭터 + 말풍선
│   └── Footer.tsx         # 푸터
├── hooks/
│   ├── useAutoSave.ts     # localStorage 자동 저장/복원
│   └── useOverflow.ts     # 텍스트 넘침 감지
├── utils/
│   ├── assets.ts          # 에셋 경로 정의 (교체 지점)
│   ├── exportImage.ts     # JPG 저장 · JSON 내보내기/불러오기 · 파일명 생성
│   ├── imageFile.ts       # 표지 업로드 (형식 검사 + 자동 축소)
│   └── sampleData.ts      # 샘플 데이터 (2025년 11월 초등 12권)
├── types/index.ts         # 데이터 타입 · 상수
└── styles/
    ├── app.css            # 앱 레이아웃 (패널/툴바)
    └── preview.css        # 소개 페이지 디자인 (653px 기준)
```

## 기술 스택

React 18 · TypeScript · Vite · html-to-image (JPG Export) · 순수 CSS
