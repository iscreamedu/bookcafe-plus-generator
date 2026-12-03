import { useEffect, useState } from 'react';
import { DownloadIcon, CloseIcon } from './icons';
import { downloadFontPack } from '../utils/exportImage';
import topbar from '../assets/help/topbar.png';
import topbarDone from '../assets/help/topbar-done.png';
import topbarExport from '../assets/help/topbar-export.png';
import batch from '../assets/help/batch.png';
import input from '../assets/help/input.png';
import preview from '../assets/help/preview.jpg';
import check from '../assets/help/check.png';

interface Props {
  onClose: () => void;
}

/** 사용법 팝업 (홈키피키 제작 도구와 같은 스타일 · 내용은 북카페플러스 신규 도서 제작 도구용) */
export default function HelpDialog({ onClose }: Props) {
  const [dl, setDl] = useState(false);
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
            고딕 등 기본 폰트로 대체되어 디자인이 달라집니다. 아래 버튼으로 폰트 4개를 한꺼번에
            내려받아 설치한 뒤 <b>브라우저를 완전히 종료했다가 다시 열어</b> 이 도구를 열어 주세요.
          </p>
          <ul>
            <li>나눔스퀘어 네오 ExtraBold · Bold — 카드 제목, 소개 문구</li>
            <li>주아(Jua) — 타이틀·리본·말풍선</li>
            <li>Vitamin(KoreanBTM) — 카테고리 라벨</li>
          </ul>
          <div className="dlrow">
            <button
              type="button"
              className="b sp plain"
              disabled={dl}
              onClick={async () => {
                setDl(true);
                try {
                  await downloadFontPack();
                } finally {
                  setDl(false);
                }
              }}
            >
              <DownloadIcon size={18} />
              {dl ? '준비 중…' : '폰트 내려받기 (zip)'}
            </button>
            <span>ZIP을 풀어 폰트 파일을 모두 설치하세요. (설치방법.txt 포함)</span>
          </div>
          <div className="warn">
            폰트 설치 전에는 미리보기·저장 이미지의 글꼴이 달라 보일 수 있습니다. 설치 후에도 그대로면
            브라우저를 다시 시작해 주세요. 처음 이미지를 내보낼 때 ‘이 컴퓨터의 폰트 사용’ 허용
            창이 뜨면 <b>허용</b>을 눌러 주세요. (폰트는 PC 밖으로 전송되지 않습니다)
          </div>

          <h3>1. 불러오기</h3>
          <img className="shotwide" src={topbar} alt="상단바 불러오기 버튼" />
          <ol className="lg">
            <li>
              <i>1</i>
              <span>
                <b>PPT 기획서 불러오기</b> — 기획서(.pptx)를 올리면 초등·중등 도서 정보가 자동으로
                채워집니다.
              </span>
            </li>
            <li>
              <i>2</i>
              <span>
                <b>이미지 파일 불러오기</b> — 표지 이미지(jpg/png/webp)를 한꺼번에 선택하면 아래
                창에서 <b>초등·중등 모두</b> 한 번에 배정·적용합니다.
              </span>
            </li>
            <li>
              <i>3</i>
              <span>
                <b>작업파일(json) 불러오기</b> — 이전에 내보낸 작업파일을 열어 이어서 작업합니다.
              </span>
            </li>
          </ol>
          <div className="two" style={{ marginTop: 12 }}>
            <figure className="shot">
              <img src={batch} alt="이미지 파일 불러오기 창" />
              <figcaption>이미지 파일 불러오기 창</figcaption>
            </figure>
            <div className="txt">
              <ul>
                <li>파일명에 도서 제목이 있거나 앞에 번호(01, 02…)가 있으면 자동으로 짝지어집니다.</li>
                <li>
                  한 파일마다 <b>초등 도서</b>와 <b>중등 도서</b>를 각각 선택할 수 있어, 같은 표지를
                  양쪽에 지정할 수 있습니다.
                </li>
                <li>틀린 곳은 선택 상자에서 바꾸고 ‘적용’을 누르면 한꺼번에 반영됩니다.</li>
              </ul>
              <img
                className="shotwide"
                src={topbarDone}
                alt="불러오기 완료 상태"
                style={{ marginTop: 10 }}
              />
              <ul>
                <li>PPT 기획서·이미지 파일을 불러오면 해당 버튼이 초록색 완료 상태로 바뀝니다.</li>
              </ul>
            </div>
          </div>

          <h3>2. 입력·수정</h3>
          <div className="two">
            <figure className="shot">
              <img src={input} alt="도서 정보 입력 카드" />
              <figcaption>도서 정보 입력 카드</figcaption>
            </figure>
            <div className="txt">
              <ul>
                <li>
                  <b>기본 설정</b>에서 연·월, 초등/중등을 정하고 <b>도서 정보</b>를 입력합니다.
                </li>
                <li>
                  카드 맨 앞 <b>⋮⋮ 아이콘을 끌어서</b> 도서 순서를 바꿉니다.
                </li>
                <li>
                  체크박스로 고른 도서는 복제 버튼으로 다른 유형(초등↔중등)에 복사할 수 있습니다.
                </li>
                <li>표지 이미지를 눌러 바꾸고, 위치·크기는 미리보기에서 조정할 수 있습니다.</li>
                <li>
                  <b>전체 초기화</b>를 누르면 입력한 내용이 모두 지워집니다.
                </li>
              </ul>
            </div>
          </div>

          <h3>3. 미리보기</h3>
          <div className="two">
            <figure className="shot">
              <img src={preview} alt="오른쪽 미리보기" />
              <figcaption>오른쪽 미리보기</figcaption>
            </figure>
            <div className="txt">
              <ul>
                <li>입력한 내용이 오른쪽에 실시간으로 표시됩니다.</li>
                <li>
                  우측 상단 <code>+</code>/<code>−</code>로 20~100% 크기를 조절합니다. (기본 50%)
                </li>
                <li>저장되는 이미지 크기는 배율과 관계없이 항상 가로 1920px입니다.</li>
              </ul>
            </div>
          </div>

          <h3>4. 점검</h3>
          <div className="two">
            <figure className="shot">
              <img src={check} alt="점검 패널" />
              <figcaption>점검 패널</figcaption>
            </figure>
            <div className="txt">
              <ul>
                <li>
                  <b>점검하기</b>를 누르면 미입력, 맞춤법·띄어쓰기, 텍스트 넘침, 표지 해상도를
                  검사합니다.
                </li>
                <li>
                  <b>위치 보기</b>로 해당 입력창으로 이동하고, <b>자동 수정</b>으로 항목별 수정을
                  합니다.
                </li>
                <li>
                  오류 목록 아래 <b>모두 자동 수정(n)</b>은 고칠 수 있는 항목을 한 번에 수정합니다.
                </li>
              </ul>
              <div className="kinds">
                <div className="kr">
                  <span className="kp err">오류</span>
                  <span>저장 전 꼭 고쳐야 하는 항목</span>
                </div>
                <div className="kr">
                  <span className="kp warn">경고</span>
                  <span>확인이 필요한 항목</span>
                </div>
                <div className="kr">
                  <span className="kp ok">이상 없음</span>
                  <span>발견된 문제 없음</span>
                </div>
                <div className="kr">
                  <span className="kp">알림</span>
                  <span>불러오기·내보내기 결과 안내</span>
                </div>
              </div>
            </div>
          </div>
          <div className="warn">
            맞춤법은 자주 틀리는 표현 위주의 규칙 기반이라 모든 오류를 잡지는 못합니다. 최종 확인은
            직접 해 주세요.
          </div>

          <h3>5. 이미지 내보내기(zip)</h3>
          <img className="shotwide" src={topbarExport} alt="이미지 내보내기 버튼" />
          <ul>
            <li>
              <b>초등 이미지 1장 + 중등 이미지 1장 + 작업파일(json) 1개</b>가 ZIP 파일 하나로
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
