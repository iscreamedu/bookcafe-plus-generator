import { useState } from 'react';
import type { PageData, SchoolType } from '../types';
import { SCHOOL_LABEL } from '../types';
import type { PptImportResult } from '../utils/pptImport';
import type { PptApplyMode, PptPlan } from '../utils/pptApply';
import { hasExistingContent } from '../utils/pptApply';
import Modal from './Modal';

interface Props {
  fileName: string;
  result: PptImportResult;
  plan: PptPlan;
  data: PageData;
  onApply: (mode: PptApplyMode) => void;
  onClose: () => void;
}

/** PPT에서 읽은 내용을 적용 전에 미리 보여 주고, 교체/추가 방식을 고르는 창 */
export default function PptImportDialog({
  fileName,
  result,
  plan,
  data,
  onApply,
  onClose,
}: Props) {
  const [mode, setMode] = useState<PptApplyMode>('replace');
  const types = (['elementary', 'middle'] as SchoolType[]).filter((t) => plan[t]);
  const existing = hasExistingContent(data, plan);

  const noCover = types.reduce((n, t) => n + plan[t]!.filter((b) => !b.cover).length, 0);
  const noText = types.reduce(
    (n, t) => n + plan[t]!.filter((b) => !b.title || !b.description).length,
    0,
  );

  return (
    <Modal
      title="PPT 내용 불러오기"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            취소
          </button>
          <button
            type="button"
            className="btn btn--primary"
            disabled={types.length === 0}
            onClick={() => onApply(mode)}
          >
            적용
          </button>
        </>
      }
    >
      <p className="modal__file">{fileName}</p>

      {types.length === 0 ? (
        <p className="panel__error">
          도서 카드를 찾지 못했습니다. 표지 그림이 들어 있는 &quot;화면 구성안&quot; 슬라이드가 있는지
          확인해 주세요.
        </p>
      ) : (
        <>
          <p className="ppt-summary">
            {result.year != null && result.month != null ? (
              <>
                <b>
                  {result.year}년 {result.month}월
                </b>{' '}
                (PPT에 적힌 연·월로 설정됩니다. 맞는지 확인해 주세요)
              </>
            ) : (
              '연·월 표기를 찾지 못해 현재 설정을 유지합니다.'
            )}
          </p>
          {result.warnings.map((w) => (
            <p className="panel__error" key={w}>
              {w}
            </p>
          ))}
          {(noCover > 0 || noText > 0) && (
            <p className="panel__hint">
              {noCover > 0 && `표지를 읽지 못한 도서 ${noCover}권. `}
              {noText > 0 && `제목/소개 문구를 읽지 못한 도서 ${noText}권. `}
              적용 후 직접 보완해 주세요.
            </p>
          )}

          {types.map((t) => (
            <div className="ppt-group" key={t}>
              <h4>
                {SCHOOL_LABEL[t]} <span>{plan[t]!.length}권</span>
              </h4>
              <ol className="ppt-books">
                {plan[t]!.map((b, i) => (
                  <li key={b.id}>
                    <span className="ppt-books__thumb">
                      {b.cover ? <img src={b.cover} alt="" /> : <em>표지 없음</em>}
                    </span>
                    <span className="ppt-books__text">
                      <b>
                        {String(i + 1).padStart(2, '0')}. {b.title || '(제목 없음)'}
                      </b>
                      <small>
                        [{b.category.replace(/\n/g, ' ') || '카테고리 없음'}]{' '}
                        {b.description || '(소개 문구 없음)'}
                      </small>
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          ))}

          {existing && (
            <fieldset className="ppt-mode">
              <legend>이미 입력된 도서가 있습니다</legend>
              <label>
                <input
                  type="radio"
                  name="ppt-mode"
                  checked={mode === 'replace'}
                  onChange={() => setMode('replace')}
                />
                PPT 내용으로 교체
              </label>
              <label>
                <input
                  type="radio"
                  name="ppt-mode"
                  checked={mode === 'append'}
                  onChange={() => setMode('append')}
                />
                기존 도서 뒤에 추가
              </label>
            </fieldset>
          )}
        </>
      )}
    </Modal>
  );
}
