import { useEffect } from 'react';
import { CloseIcon } from './icons';

interface Props {
  onClose: () => void;
}

/** 사용법 팝업 (홈키피키 제작 도구와 같은 스타일 · 내용은 북카페플러스 신규 도서 제작 도구용) */
export default function HelpDialog({ onClose }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="hmodal" role="dialog" aria-modal="true" aria-label="사용법">
        <div className="hmh">
          <b>사용법</b>
          <button type="button" className="icon-btn" aria-label="닫기" onClick={onClose}>
            <CloseIcon size={16} />
          </button>
        </div>
        <div className="hmb">
          <h3>작업 순서</h3>
          <div className="flow">
            <div>
              <b>① 폰트 설치</b>
              처음 한 번, 아래 ‘폰트 설치’를 참고해 PC에 설치
            </div>
            <div>
              <b>② 불러오기</b>
              PPT 기획서 → 이미지 파일 순으로 불러오기
            </div>
            <div>
              <b>③ 확인·수정</b>
              왼쪽 입력창과 오른쪽 미리보기로 확인
            </div>
            <div>
              <b>④ 점검</b>
              점검하기로 오류·경고 확인 후 수정
            </div>
            <div>
              <b>⑤ 내보내기</b>
              이미지 내보내기(zip)로 저장
            </div>
          </div>

          <h3>폰트 설치 (처음 한 번)</h3>
          <p style={{ margin: '0 0 4px' }}>
            미리보기와 저장 이미지에는 <b>PC에 설치된 폰트</b>가 사용됩니다. 설치되어 있지 않으면 맑은
            고딕 등 기본 폰트로 대체되어 디자인이 달라집니다. 아래 폰트를 내려받아 설치한 뒤{' '}
            <b>브라우저를 완전히 종료했다가 다시 열어</b> 이 도구를 열어 주세요.
          </p>
          <div className="fontrow">
            <b>
              나눔스퀘어 네오 (Bold · ExtraBold)
              <small>카드 제목·소개 문구 · 네이버 무료 배포</small>
            </b>
            <a href="https://hangeul.naver.com/font/nanum" target="_blank" rel="noreferrer">
              내려받기 ↗
            </a>
          </div>
          <div className="fontrow">
            <b>
              주아 (Jua)
              <small>타이틀·리본·말풍선 · 구글 폰트(OFL) 무료</small>
            </b>
            <a href="https://fonts.google.com/specimen/Jua" target="_blank" rel="noreferrer">
              내려받기 ↗
            </a>
          </div>
          <div className="fontrow">
            <b>
              KoreanBTM
              <small>카테고리 라벨 · 유료 폰트(라이선스 보유 시에만 설치)</small>
            </b>
            <span>직접 설치</span>
          </div>
          <div className="warn">
            KoreanBTM이 없으면 카테고리 라벨은 맑은 고딕으로 표시·저장됩니다. 설치 후 폰트가 바뀌지
            않으면 브라우저를 다시 시작해 주세요.
          </div>

          <h3>불러오기</h3>
          <ol className="lg">
            <li>
              <i>1</i>
              <span>
                <b>PPT 기획서 불러오기</b> — 기획서(.pptx)를 올리면 초등·중등 도서 정보가 자동으로
                채워집니다. 불러오면 버튼이 초록색 ‘완료’ 상태로 바뀝니다.
              </span>
            </li>
            <li>
              <i>2</i>
              <span>
                <b>이미지 파일 불러오기</b> — 표지 이미지(jpg/png/webp)를 한꺼번에 선택하면{' '}
                <b>초등·중등 모두</b> 파일명(제목·번호) 기준으로 자동 배정됩니다. 틀린 곳은 선택
                상자에서 바꾸고 한 번에 적용하세요.
              </span>
            </li>
            <li>
              <i>3</i>
              <span>
                <b>작업파일(json) 불러오기</b> — 이전에 내보낸 작업파일을 열어 이어서 작업합니다.
              </span>
            </li>
          </ol>

          <h3>입력·수정</h3>
          <ul>
            <li>
              왼쪽 <b>기본 정보</b>에서 연·월, 초등/중등을 정하고 <b>도서 정보</b>를 입력합니다.
             
            </li>
            <li>
              도서 카드 왼쪽 <b>⋮⋮ 아이콘을 끌어서</b> 순서를 바꿉니다. 체크한 도서는 복제 버튼으로
              다른 유형(초등↔중등)에 복사할 수 있습니다.
            </li>
            <li>
              오른쪽 미리보기는 <code>+</code>/<code>−</code>로 20~100% 크기를 조절합니다. (저장 크기는
              항상 1920px 기준)
            </li>
            <li>
              <b>전체 초기화</b>를 누르면 입력한 내용이 모두 지워집니다.
            </li>
          </ul>

          <h3>점검</h3>
          <p style={{ margin: '0 0 4px' }}>
            <b>점검하기</b>를 누르면 아래 항목을 검사합니다. 항목의 <b>위치 보기</b>로 해당 입력창으로
            이동하고, 목록 아래 <b>모두 자동 수정</b>으로 고칠 수 있는 항목을 한 번에 수정합니다.
          </p>
          <div className="kinds">
            <div className="kr">
              <span className="kp err">오류</span>
              <span>필수 항목 미입력, 텍스트 넘침 등 저장 전 꼭 고쳐야 하는 항목</span>
            </div>
            <div className="kr">
              <span className="kp warn">경고</span>
              <span>맞춤법·띄어쓰기, 표지 해상도 부족 등 확인이 필요한 항목</span>
            </div>
            <div className="kr">
              <span className="kp ok">이상 없음</span>
              <span>발견된 문제가 없는 상태</span>
            </div>
            <div className="kr">
              <span className="kp">알림</span>
              <span>불러오기·내보내기 결과 등 작업 안내 (모두 지우기 가능)</span>
            </div>
          </div>
          <div className="warn">
            맞춤법은 자주 틀리는 표현 위주의 규칙 기반이라 모든 오류를 잡지는 못합니다. 최종 확인은
            직접 해 주세요.
          </div>

          <h3>이미지 내보내기(zip)</h3>
          <ul>
            <li>
              <b>초등 이미지 1장 + 중등 이미지 1장 + 작업파일(json) 1개</b>가 하나의 ZIP 파일로
              저장됩니다. (예: <code>[초중등]홈런북카페플러스_신규도서_2512.zip</code>)
            </li>
            <li>
              초등 또는 중등 한쪽에 입력 데이터가 없으면 확인 팝업이 뜨고, ‘계속 저장’ 시 입력된
              쪽만 담깁니다.
            </li>
            <li>
              입력 내용은 이 브라우저에 자동 저장되지만, 작업을 마치면 작업파일(json)도 꼭 함께
              보관해 주세요.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
