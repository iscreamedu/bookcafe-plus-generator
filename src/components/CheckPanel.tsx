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

interface Props {
  data: PageData;
  onChange: (next: PageData) => void;
  /** 이슈 위치(입력칸·미리보기)로 이동 */
  onLocate: (issue: CheckIssue) => void;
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

/** 왼쪽 패널 하단 점검 패널: 필수 입력·맞춤법·띄어쓰기·넘침·표지 해상도 점검 + 자동 수정 */
export default function CheckPanel({ data, onChange, onLocate }: Props) {
  const [result, setResult] = useState<Result | null>(null);
  const [running, setRunning] = useState(false);
  const [open, setOpen] = useState(true);

  const stale = !!result && result.signature !== dataSignature(data);

  const run = async (target: PageData = data) => {
    setRunning(true);
    try {
      const issues = await checkAll(target, collectOverflow());
      setResult({ issues, signature: dataSignature(target) });
      setOpen(true);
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

  const renderGroup = (title: string, tone: 'error' | 'warn', list: CheckIssue[]) =>
    list.length > 0 && (
      <div className={`check-group check-group--${tone}`}>
        <h3>
          {title} <span>{list.length}</span>
        </h3>
        <ul>
          {list.map((issue) => (
            <li key={issue.id}>
              <div className="check-item__head">
                <span className="check-item__kind">{KIND_LABEL[issue.kind]}</span>
                <span className="check-item__where">
                  [{typeLabel(issue.schoolType)}] {String(issue.bookNo).padStart(2, '0')}.{' '}
                  {issue.bookTitle || '제목 없음'} · {FIELD_LABEL[issue.field]}
                </span>
              </div>
              <p className="check-item__msg">{issue.message}</p>
              {issue.fix && issue.before != null && (
                <p className="check-item__diff">
                  <del>{issue.before}</del>
                  <span>→</span>
                  <ins>{issue.after}</ins>
                </p>
              )}
              <div className="check-item__actions">
                <button type="button" onClick={() => onLocate(issue)}>
                  위치 보기
                </button>
                {issue.fix && (
                  <button type="button" className="is-fix" onClick={() => fixOne(issue)}>
                    수정
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    );

  return (
    <section className="panel__section check-panel">
      <h2>
        점검
        {result && (
          <span className="panel__count">
            {' '}
            (오류 {errors.length} · 경고 {warns.length})
          </span>
        )}
      </h2>
      <p className="panel__hint">
        미입력, 맞춤법·띄어쓰기, 텍스트 넘침, 표지 해상도를 점검합니다. 맞춤법은 자주 틀리는
        표현 위주의 규칙 기반이라 모든 오류를 잡지는 못하니, 최종 확인은 직접 해 주세요.
      </p>

      <div className="check-actions">
        <button
          type="button"
          className="check-run"
          onClick={() => run()}
          disabled={running}
        >
          {running ? '점검 중…' : result ? '다시 점검하기' : '점검하기'}
        </button>
        {fixable.length > 0 && (
          <button type="button" className="check-fixall" onClick={fixAll}>
            자동 수정 ({fixable.length})
          </button>
        )}
        {result && (
          <button type="button" className="check-toggle" onClick={() => setOpen((o) => !o)}>
            {open ? '접기' : '펼치기'}
          </button>
        )}
      </div>

      {result && open && (
        <div className={`check-result${stale ? ' is-stale' : ''}`}>
          {stale && (
            <p className="check-stale">내용이 바뀌었습니다. 다시 점검해 주세요.</p>
          )}
          {result.issues.length === 0 ? (
            <p className="check-ok">✔ 문제가 발견되지 않았습니다.</p>
          ) : (
            <>
              {renderGroup('오류 (수정 필요)', 'error', errors)}
              {renderGroup('경고 (검토)', 'warn', warns)}
            </>
          )}
        </div>
      )}
    </section>
  );
}
