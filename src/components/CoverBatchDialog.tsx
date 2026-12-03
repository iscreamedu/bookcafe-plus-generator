import { useMemo, useState } from 'react';
import type { Book } from '../types';
import { autoAssign } from '../utils/coverMatch';
import Modal from './Modal';

export interface BatchFile {
  name: string;
  dataUrl: string;
}

interface Props {
  files: BatchFile[];
  /** 파일을 읽지 못한 항목 설명 */
  errors: string[];
  books: Book[];
  /** 다른 유형에도 같은 제목 도서가 있으면 그 개수 (체크박스 표시용) */
  otherMatchCount: number;
  otherLabel: string;
  onApply: (assign: Record<string, string>, alsoOther: boolean) => void;
  onClose: () => void;
}

/** 원본 표지 일괄 추가: 파일 ↔ 도서 배정을 확인·수정한 뒤 적용 */
export default function CoverBatchDialog({
  files,
  errors,
  books,
  otherMatchCount,
  otherLabel,
  onApply,
  onClose,
}: Props) {
  const [assign, setAssign] = useState<(string | null)[]>(() =>
    autoAssign(
      books.map((b) => ({ id: b.id, title: b.title })),
      files.map((f) => f.name),
    ),
  );
  const [alsoOther, setAlsoOther] = useState(true);

  const label = useMemo(() => {
    const m = new Map<string, string>();
    books.forEach((b, i) =>
      m.set(b.id, `${String(i + 1).padStart(2, '0')}. ${b.title || '(제목 없음)'}`),
    );
    return m;
  }, [books]);

  const change = (fileIdx: number, bookId: string) =>
    setAssign((prev) =>
      prev.map((cur, i) => {
        if (i === fileIdx) return bookId || null;
        // 같은 도서에 중복 배정되지 않도록 기존 배정 해제
        return bookId && cur === bookId ? null : cur;
      }),
    );

  const count = assign.filter(Boolean).length;
  const apply = () => {
    const map: Record<string, string> = {};
    assign.forEach((bookId, i) => {
      if (bookId) map[bookId] = files[i].dataUrl;
    });
    onApply(map, alsoOther);
  };

  return (
    <Modal
      title="원본 표지 이미지 일괄 추가"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            취소
          </button>
          <button
            type="button"
            className="btn btn--primary"
            disabled={count === 0}
            onClick={apply}
          >
            {count}권에 적용
          </button>
        </>
      }
    >
      <p className="panel__hint">
        파일명에 도서 제목이 들어 있거나 앞에 번호(01, 02…)가 있으면 자동으로 짝지어집니다.
        나머지는 파일명 순서대로 배정했으니, 틀린 곳은 선택해서 바꿔 주세요.
      </p>
      {errors.map((e) => (
        <p className="panel__error" key={e}>
          {e}
        </p>
      ))}

      <ul className="batch-list">
        {files.map((f, i) => (
          <li key={`${f.name}-${i}`}>
            <img src={f.dataUrl} alt="" />
            <div className="batch-list__main">
              <span className="batch-list__name" title={f.name}>
                {f.name}
              </span>
              <select value={assign[i] ?? ''} onChange={(e) => change(i, e.target.value)}>
                <option value="">배정 안 함</option>
                {books.map((b) => (
                  <option key={b.id} value={b.id}>
                    {label.get(b.id)}
                  </option>
                ))}
              </select>
            </div>
          </li>
        ))}
      </ul>

      {otherMatchCount > 0 && (
        <label className="batch-other">
          <input
            type="checkbox"
            checked={alsoOther}
            onChange={(e) => setAlsoOther(e.target.checked)}
          />
          {otherLabel}에 같은 제목의 도서({otherMatchCount}권)에도 같은 표지 적용
        </label>
      )}
    </Modal>
  );
}
