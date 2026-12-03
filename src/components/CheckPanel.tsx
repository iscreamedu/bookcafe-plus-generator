import { useMemo, useState } from 'react';
import type { PageData } from '../types';
import {
  FIELD_LABEL,
  applyIssueFixes,
  checkAll,
  collectOverflow,
  dataSignature,
  typeLabel,
  type CheckIssue,
} from '../utils/checkBooks';
import type { Notice } from '../hooks/useNotices';
import {
  ChevronRightIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  ClipboardCheckIcon,
  CloseIcon,
  InfoIcon,
  TriangleAlertIcon,
} from './icons';

interface Props {
  data: PageData;
  onChange: (next: PageData) => void;
  /** 이슈 위치(입력칸·미리보기)로 이동 */
  onLocate: (issue: CheckIssue) => void;
  /** 작업 안내(notice/alert) 목록 — 모두 이 패널에 출력 */
  notices: Notice[];
  onDismissNotice: (id: number) => void;
  onClearNotices: () => void;
  /** 진행 중인 작업 문구 (예: PPT를 읽는 중…) */
  busy: string | null;
  open: boolean;
  onToggle: () => void;
}

interface Result {
  issues: CheckIssue[];
  /** 점검 시점의 내용 서명 — 이후 편집되면 결과를 흐리게 표시 */
  signature: string;
}

const KIND_LABEL: Record<CheckIssue['kind'], string> = {
  missing: '미입력',
  spelling: '맞춤법',
  spacing: '띄어쓰기',
  format: '표기',
  overflow: '넘침',
  resolution: '해상도',
  duplicate: '중복',
};

/**
 * 점검 패널(왼쪽 패널 하단 카드).
 * - 필수 입력·맞춤법·띄어쓰기·넘침·표지 해상도 점검 + 위치 보기 + 자동 수정
 * - 이미지 내보내기·불러오기 등 모든 작업 안내(notice/alert)도 이곳에 출력
 */
export default function CheckPanel({
  data,
  onChange,
  onLocate,
  notices,
  onDismissNotice,
  onClearNotices,
  busy,
  open,
  onToggle,
}: Props) {
  const [result, setResult] = useState<Result | null>(null);
  const [running, setRunning] = useState(false);

  const stale = !!result && result.signature !== dataSignature(data);

  const run = async (target: PageData = data) => {
    setRunning(true);
    try {
      const issues = await checkAll(target, collectOverflow());
      setResult({ issues, signature: dataSignature(target) });
      if (!open) onToggle();
    } finally {
      setRunning(false);
    }
  };

  const errors = useMemo(() => result?.issues.filter((i) => i.severity === 'error') ?? [], [result]);
  const warns = useMemo(() => result?.issues.filter((i) => i.severity === 'warn') ?? [], [result]);
  const fixable = useMemo(() => result?.issues.filter((i) => i.fix) ?? [], [result]);

  const fixOne = (issue: CheckIssue) => {
    const next = applyIssueFixes(data, [issue]);
    onChange(next);
    // 렌더 반영 후 다시 점검 (넘침 측정이 DOM에 의존)
    window.setTimeout(() => run(next), 350);
  };

  const fixAll = () => {
    if (!result) return;
    const next = applyIssueFixes(data, fixable);
    onChange(next);
    window.setTimeout(() => run(next), 350);
  };

  const tone: 'none' | 'ok' | 'warn' | 'err' = !result
    ? 'none'
    : errors.length > 0
      ? 'err'
      : warns.length > 0
        ? 'warn'
        : 'ok';

  const HeadIcon = tone === 'err' ? CircleAlertIcon : tone === 'warn' ? TriangleAlertIcon : ClipboardCheckIcon;

  const renderIssue = (issue: CheckIssue) => (
    <li
      key={issue.id}
      className={`ck ${issue.severity === 'error' ? 'err' : 'warn'}`}
    >
      <span className="ck__ic">
        {issue.severity === 'error' ? <CircleAlertIcon size={14} /> : <TriangleAlertIcon size={14} />}
      </span>
      <div className="ck__tx">
        <div className="ck__where">
          <b>{KIND_LABEL[issue.kind]}</b> [{typeLabel(issue.schoolType)}]{' '}
          {String(issue.bookNo).padStart(2, '0')}. {issue.bookTitle || '제목 없음'} ·{' '}
          {FIELD_LABEL[issue.field]}
        </div>
        <div className="ck__msg">{issue.message}</div>
        {issue.fix && issue.before != null && (
          <div className="ck__diff">
            <del>{issue.before}</del>
            <span>→</span>
            <ins>{issue.after}</ins>
          </div>
        )}
      </div>
      <div className="ck__act">
        <button type="button" className="txtbtn" onClick={() => onLocate(issue)}>
          위치 보기
        </button>
        {issue.fix && (
          <button type="button" className="txtbtn is-fix" onClick={() => fixOne(issue)}>
            자동 수정
          </button>
        )}
      </div>
    </li>
  );

  const fixAllEl =
    fixable.length > 0 && !stale ? (
      <div className="ck-fixall">
        <button type="button" className="txtbtn danger" onClick={fixAll}>
          모두 자동 수정 ({fixable.length})
        </button>
      </div>
    ) : null;

  return (
    <section className={`grp checks is-${tone}${open ? ' is-open' : ''}`}>
      <div className="grp__sum">
        <button type="button" className="grp__toggle" onClick={onToggle} aria-expanded={open}>
          <span className="chev">
            <ChevronRightIcon size={16} />
          </span>
          <span className="ic">
            <HeadIcon size={18} />
          </span>
          <span className="grp__title">점검</span>
          {errors.length > 0 && <span className="cpill err">오류 {errors.length}</span>}
          {warns.length > 0 && <span className="cpill warn">경고 {warns.length}</span>}
          {result && !stale && tone === 'ok' && <span className="cpill ok">이상 없음</span>}
          {notices.length > 0 && <span className="cpill note">알림 {notices.length}</span>}
        </button>
        <button
          type="button"
          className="b s sp ckbtn"
          onClick={() => run()}
          disabled={running}
        >
          <ClipboardCheckIcon size={15} />
          <span className="lb">{running ? '점검 중…' : result ? '다시 점검하기' : '점검하기'}</span>
        </button>
      </div>

      {open && (
        <div className="grp__body">
          {(busy || notices.length > 0) && (
            <ul className="cklist">
              {busy && (
                <li className="ck info">
                  <span className="ck__ic">
                    <InfoIcon size={14} />
                  </span>
                  <div className="ck__tx">
                    <div className="ck__msg">{busy}</div>
                  </div>
                </li>
              )}
              {notices.map((n) => (
                <li key={n.id} className={`ck ${n.level === 'error' ? 'err' : n.level}`}>
                  <span className="ck__ic">
                    {n.level === 'error' ? (
                      <CircleAlertIcon size={14} />
                    ) : n.level === 'warn' ? (
                      <TriangleAlertIcon size={14} />
                    ) : (
                      <CircleCheckIcon size={14} />
                    )}
                  </span>
                  <div className="ck__tx">
                    <div className="ck__msg">{n.text}</div>
                  </div>
                  <button
                    type="button"
                    className="ck__x"
                    aria-label="알림 닫기"
                    onClick={() => onDismissNotice(n.id)}
                  >
                    <CloseIcon size={14} />
                  </button>
                </li>
              ))}
              {notices.length > 1 && (
                <li className="ck__clear">
                  <button type="button" className="txtbtn" onClick={onClearNotices}>
                    알림 모두 지우기
                  </button>
                </li>
              )}
            </ul>
          )}

          {!result && !busy && notices.length === 0 && (
            <p className="grp__hint">
              미입력, 맞춤법·띄어쓰기, 텍스트 넘침, 표지 해상도를 점검합니다. 맞춤법은 자주 틀리는
              표현 위주의 규칙 기반이라 모든 오류를 잡지는 못하니, 최종 확인은 직접 해 주세요.
            </p>
          )}

          {result && (
            <div className={`check-result${stale ? ' is-stale' : ''}`}>
              {stale && (
                <div className="ck warn">
                  <span className="ck__ic">
                    <TriangleAlertIcon size={14} />
                  </span>
                  <div className="ck__tx">
                    <div className="ck__msg">내용이 바뀌었습니다. 다시 점검해 주세요.</div>
                  </div>
                </div>
              )}
              {result.issues.length === 0 ? (
                <div className="ck ok">
                  <span className="ck__ic">
                    <CircleCheckIcon size={14} />
                  </span>
                  <div className="ck__tx">
                    <div className="ck__msg">문제가 발견되지 않았습니다.</div>
                  </div>
                </div>
              ) : (
                <>
                  {errors.length > 0 && <ul className="cklist">{errors.map(renderIssue)}</ul>}
                  {errors.length > 0 && fixAllEl}
                  {warns.length > 0 && <ul className="cklist">{warns.map(renderIssue)}</ul>}
                  {errors.length === 0 && fixAllEl}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
