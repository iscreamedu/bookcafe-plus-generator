import {
  BookOpenTextIcon,
  DownloadIcon,
  FileJsonIcon,
  FileTextIcon,
  HelpCircleIcon,
  ImageIcon,
} from './icons';

interface Props {
  onPpt: () => void;
  onImages: () => void;
  onJson: () => void;
  onExport: () => void;
  onHelp: () => void;
  /** 불러오기 완료 표시 */
  pptDone: boolean;
  imagesDone: boolean;
  /** 불러오기 등 진행 중인 작업이 있으면 버튼 잠금 */
  busy: boolean;
  exporting: boolean;
}

/** 상단바: 제작 도구명 + 불러오기 3종(좌) + 이미지 내보내기(우) */
export default function TopBar({
  onPpt,
  onImages,
  onJson,
  onExport,
  onHelp,
  pptDone,
  imagesDone,
  busy,
  exporting,
}: Props) {
  return (
    <header className="apptop">
      <div className="apptop__brand">
        <BookOpenTextIcon size={30} />
        <h1>북카페플러스 신규 도서 소개 제작 도구</h1>
      </div>

      <button type="button" className={`b sp${pptDone ? ' ok' : ''}`} onClick={onPpt} disabled={busy || exporting}>
        <FileTextIcon size={18} />
        PPT 기획서 불러오기
      </button>
      <button type="button" className={`b sp${imagesDone ? ' ok' : ''}`} onClick={onImages} disabled={busy || exporting}>
        <ImageIcon size={18} />
        이미지 파일 불러오기
      </button>
      <button type="button" className="b sp" onClick={onJson} disabled={busy || exporting}>
        <FileJsonIcon size={18} />
        작업파일(json) 불러오기
      </button>

      <span className="apptop__spacer" />

      <button type="button" className="b sp plain" onClick={onHelp}>
        <HelpCircleIcon size={18} />
        사용법
      </button>
      <button type="button" className="b pill p" onClick={onExport} disabled={busy || exporting}>
        <DownloadIcon size={18} />
        {exporting ? '내보내는 중…' : '이미지 내보내기(zip)'}
      </button>
    </header>
  );
}
