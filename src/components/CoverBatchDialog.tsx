import { useMemo, useState } from 'react';
import type { Book, SchoolType } from '../types';
import { SCHOOL_LABEL } from '../types';
import { autoAssign } from '../utils/coverMatch';
import Modal from './Modal';

export interface BatchFile {
  name: string;
  dataUrl: string;
}

/** 유형별 { 도서 id → 표지 dataUrl } */
export type BatchAssign = Record<SchoolType, Record<string, string>>;

const TYPES: SchoolType[] = ['elementary', 'middle'];

interface Props {
  files: BatchFile[];
  /** 파일을 읽지 못한 항목 설명 */
  errors: string[];
  booksByType: Record<SchoolType, Book[]>;
  onApply: (assign: BatchAssign) => void;
  onClose: () => void;
}

/** 이미지 파일 불러오기: 초등·중등을 한꺼번에 배정·확인한 뒤 한 번에 적용 */
export default function CoverBatchDialog({ files, errors, booksByType, onApply, onClose }: Props) {
  const [assign, setAssign] = useState<Record<SchoolType, (string | null)[]>>(() => {
    const init = {} as Record<SchoolType, (string | null)[]>;
    TYPES.forEach((t) => {
      init[t] = autoAssign(
        booksByType[t].map((b) => ({ id: b.id, title: b.title })),
        files.map((f) => f.name),
      );
    });
    return init;
  });

  const label = useMemo(() => {
    const m = new Map<string, string>();
    TYPES.forEach((t) =>
      booksByType[t].forEach((b, i) =>
        m.set(b.id, `${String(i + 1).padStart(2, '0')}. ${b.title || '(제목 없음)'}`),
      ),
    );
    return m;
  }, [booksByType]);

  const change = (t: SchoolType, fileIdx: number, bookId: string) =>
    setAssign((prev) => ({
      ...prev,
      [t]: prev[t].map((cur, i) => {
        if (i === fileIdx) return bookId || null;
        // 같은 유형 안에서 한 도서에 중복 배정되지 않도록 기존 배정 해제
        return bookId && cur === bookId ? null : cur;
      }),
    }));

  const counts = TYPES.map((t) => assign[t].filter(Boolean).length);
  const total = counts[0] + counts[1];

  const apply = () => {
    const out = { elementary: {}, middle: {} } as BatchAssign;
    TYPES.forEach((t) =>
      assign[t].forEach((bookId, i) => {
        if (bookId) out[t][bookId] = files[i].dataUrl;
      }),
    );
    onApply(out);
  };

  return (
    <Modal
      title="이미지 파일 불러오기 (초등·중등 한꺼번에)"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            취소
          </button>
          <button type="button" className="btn btn--primary" disabled={total === 0} onClick={apply}>
            초등 {counts[0]}권 · 중등 {counts[1]}권 적용
          </button>
        </>
      }
    >
      <p className="panel__hint">
        파일명에 도서 제목이 들어 있거나 앞에 번호(01, 02…)가 있으면 자동으로 짝지어집니다. 나머지는
        파일명 순서대로 배정했으니, 틀린 곳은 선택해서 바꿔 주세요. 같은 표지를 초등·중등에 모두
        지정할 수 있습니다.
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
              <div className="batch-list__selects">
                {TYPES.map((t) => (
                  <label key={t} className="batch-list__sel">
                    <span>{SCHOOL_LABEL[t]}</span>
                    <select
                      aria-label={`${f.name} ${SCHOOL_LABEL[t]} 도서`}
                      value={assign[t][i] ?? ''}
                      onChange={(e) => change(t, i, e.target.value)}
                    >
                      <option value="">배정 안 함</option>
                      {booksByType[t].map((b) => (
                        <option key={b.id} value={b.id}>
                          {label.get(b.id)}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
