import { useEffect, useRef, useState } from 'react';
import type { Book, PageData, SchoolType } from '../types';
import { MAX_BOOKS, MIN_BOOKS, SCHOOL_LABEL, otherSchoolType } from '../types';
import { emptyBook, newId, createDefaultData } from '../utils/sampleData';
import { readCoverFile } from '../utils/imageFile';
import { exportJson, importJson } from '../utils/exportImage';
import { DotsIcon, CopyIcon, CloseIcon, TrashIcon } from './icons';

interface Props {
  data: PageData;
  onChange: (next: PageData) => void;
  onExportJpeg: () => void;
  exporting: boolean;
  saveStatus: 'saved' | 'saving' | 'error';
}

export default function ControlPanel({
  data,
  onChange,
  onExportJpeg,
  exporting,
  saveStatus,
}: Props) {
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** 초등/중등 복제 대상으로 체크된 도서 id 목록 */
  const [selected, setSelected] = useState<Set<string>>(new Set());
  /** 권수 입력값 (Enter/포커스 아웃 시에만 실제 반영) */
  const [countDraft, setCountDraft] = useState('');
  /** 드래그 재정렬 상태 */
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const type = data.schoolType;
  const other = otherSchoolType(type);
  const typeLabel = SCHOOL_LABEL[type];
  const otherLabel = SCHOOL_LABEL[other];
  const books = data.booksByType[type];

  // 편집 중인 유형이 바뀌면 선택 해제
  useEffect(() => setSelected(new Set()), [type]);

  // 도서 수가 바뀌면(복제·삭제 포함) 권수 입력값 동기화
  useEffect(() => setCountDraft(String(books.length)), [books.length, type]);

  const update = (patch: Partial<PageData>) => onChange({ ...data, ...patch });

  const setBooks = (next: Book[], target: SchoolType = type) =>
    update({ booksByType: { ...data.booksByType, [target]: next } });

  const updateBook = (id: string, patch: Partial<Book>) =>
    setBooks(books.map((b) => (b.id === id ? { ...b, ...patch } : b)));

  /** 권수 변경: 늘어나면 빈 폼 추가, 줄어들면 뒤에서부터 제거 */
  const setCount = (count: number) => {
    const next = [...books];
    while (next.length < count) next.push(emptyBook());
    next.length = count;
    setBooks(next);
  };

  /** 권수 입력 확정: 범위 보정 + 내용 있는 도서가 잘릴 땐 확인 */
  const commitCount = () => {
    const n = Math.round(Number(countDraft));
    if (!Number.isFinite(n) || countDraft.trim() === '') {
      setCountDraft(String(books.length));
      return;
    }
    const clamped = Math.min(MAX_BOOKS, Math.max(MIN_BOOKS, n));
    if (clamped < books.length) {
      const removed = books.slice(clamped);
      const hasContent = removed.some((b) => b.title || b.description || b.cover);
      if (
        hasContent &&
        !window.confirm(
          `${clamped}권으로 줄이면 ${clamped + 1}번 이후 도서의 입력 내용이 삭제됩니다. 계속할까요?`,
        )
      ) {
        setCountDraft(String(books.length));
        return;
      }
    }
    setCount(clamped);
    setCountDraft(String(clamped));
  };

  /** from 위치 도서를 to 위치로 이동 (드래그 재정렬) */
  const moveBookTo = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= books.length || to >= books.length)
      return;
    const next = [...books];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setBooks(next);
  };

  const duplicateBook = (index: number) => {
    if (books.length >= MAX_BOOKS) return;
    const next = [...books];
    next.splice(index + 1, 0, { ...next[index], id: newId() });
    setBooks(next);
  };

  const deleteBook = (index: number) => {
    if (books.length <= MIN_BOOKS) return;
    setBooks(books.filter((_, i) => i !== index));
  };

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  /** 체크된 도서를 다른 유형 목록에 복제.
   *  대상 목록 끝의 빈 입력폼 자리부터 채우고, 최대 12권까지 추가합니다. */
  const copySelectedToOther = () => {
    const picked = books.filter((b) => selected.has(b.id));
    if (picked.length === 0) return;

    const isEmpty = (b: Book) => !b.title && !b.description && !b.cover;
    const target = data.booksByType[other];
    // 끝에서부터 이어지는 빈 폼은 복제본으로 대체
    let insertPos = target.length;
    while (insertPos > 0 && isEmpty(target[insertPos - 1])) insertPos--;

    const capacity = MAX_BOOKS - insertPos;
    if (capacity <= 0) {
      setNotice(`${otherLabel} 도서가 이미 최대 ${MAX_BOOKS}권이라 복제할 수 없습니다.`);
      return;
    }
    const toCopy = picked.slice(0, capacity).map((b) => ({ ...b, id: newId() }));
    const next = [...target.slice(0, insertPos), ...toCopy];
    // 기존 권수 설정보다 짧아지지 않도록 빈 폼으로 보충
    while (next.length < target.length && next.length < MAX_BOOKS) next.push(emptyBook());

    setBooks(next, other);
    setSelected(new Set());
    setNotice(
      toCopy.length < picked.length
        ? `${otherLabel} 최대 권수 제한으로 ${picked.length}권 중 ${toCopy.length}권만 복제했습니다.`
        : `선택한 ${toCopy.length}권을 ${otherLabel} 도서로 복제했습니다.`,
    );
  };

  /** 현재 유형 전체 도서로 다른 유형 목록을 교체 */
  const copyAllToOther = () => {
    if (
      !window.confirm(
        `${otherLabel} 도서 ${data.booksByType[other].length}권을 현재 ${typeLabel} 도서 ${books.length}권으로 교체할까요?`,
      )
    ) {
      return;
    }
    setBooks(books.map((b) => ({ ...b, id: newId() })), other);
    setNotice(`${typeLabel} 도서 ${books.length}권 전체를 ${otherLabel}(으)로 복제했습니다.`);
  };

  const handleCover = async (id: string, file: File | undefined) => {
    if (!file) return;
    try {
      setError(null);
      updateBook(id, { cover: await readCoverFile(file) });
    } catch (e) {
      setError(e instanceof Error ? e.message : '이미지 업로드에 실패했습니다.');
    }
  };

  const handleImportJson = async (file: File | undefined) => {
    if (!file) return;
    try {
      setError(null);
      onChange(await importJson(file));
    } catch {
      setError('JSON 파일을 불러올 수 없습니다. 형식을 확인해 주세요.');
    }
  };

  const isOdd = books.length % 2 === 1;

  return (
    <aside className="panel">
      <h1 className="panel__logo">
        신규 도서 소개 페이지 <b>생성기</b>
      </h1>

      {error && <p className="panel__error">{error}</p>}

      {/* ── 기본 설정 ─────────────────────────── */}
      <section className="panel__section">
        <h2>기본 설정</h2>

        <div className="field">
          <label>유형</label>
          <div className="segmented">
            {(['elementary', 'middle'] as SchoolType[]).map((t) => (
              <button
                key={t}
                type="button"
                className={data.schoolType === t ? 'is-active' : ''}
                onClick={() => update({ schoolType: t })}
              >
                {SCHOOL_LABEL[t]}
              </button>
            ))}
          </div>
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="year">연도</label>
            <input
              id="year"
              type="number"
              min={2000}
              max={2100}
              value={data.year}
              onChange={(e) => update({ year: Number(e.target.value) })}
            />
          </div>
          <div className="field">
            <label htmlFor="month">월</label>
            <select
              id="month"
              value={data.month}
              onChange={(e) => update({ month: Number(e.target.value) })}
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  {m}월
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="count">권수 ({MIN_BOOKS}~{MAX_BOOKS})</label>
            <input
              id="count"
              type="number"
              min={MIN_BOOKS}
              max={MAX_BOOKS}
              value={countDraft}
              onChange={(e) => setCountDraft(e.target.value)}
              onBlur={commitCount}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
            />
          </div>
        </div>

        {isOdd && (
          <p className="panel__hint">
            홀수 권이므로 마지막 칸에 캐릭터가 배치됩니다. (말풍선 문구는
            캐릭터 통이미지에 포함 — 변경하려면 assets의 odd-figure.png 교체)
          </p>
        )}
      </section>

      {/* ── 도서 입력 ─────────────────────────── */}
      <section className="panel__section">
        {books.map((book, i) => (
          <div
            className={`book-row${dragOverIndex === i ? ' is-drag-over' : ''}${
              dragIndex === i ? ' is-dragging' : ''
            }`}
            key={book.id}
            onDragOver={(e) => {
              if (dragIndex === null) return;
              e.preventDefault();
              setDragOverIndex(i);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragIndex !== null) moveBookTo(dragIndex, i);
              setDragIndex(null);
              setDragOverIndex(null);
            }}
          >
            {/* 드래그 핸들 (박스 바깥 왼쪽) */}
            <button
              type="button"
              className="book-drag-handle"
              draggable
              title="드래그해서 순서 변경"
              onDragStart={(e) => {
                setDragIndex(i);
                e.dataTransfer.effectAllowed = 'move';
              }}
              onDragEnd={() => {
                setDragIndex(null);
                setDragOverIndex(null);
              }}
            >
              <DotsIcon />
            </button>

            <fieldset className="book-form">
              <div className="book-form__head">
                <label className="book-form__select" title={`${otherLabel} 복제 대상으로 선택`}>
                  <input
                    type="checkbox"
                    checked={selected.has(book.id)}
                    onChange={() => toggleSelect(book.id)}
                  />
                  <span className="book-form__no">
                    {String(i + 1).padStart(2, '0')}. {book.title || '제목 없음'}
                  </span>
                </label>
                <div className="book-form__actions">
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => duplicateBook(i)}
                    disabled={books.length >= MAX_BOOKS}
                    title="복제"
                  >
                    <CopyIcon />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => deleteBook(i)}
                    disabled={books.length <= MIN_BOOKS}
                    title="삭제"
                  >
                    <CloseIcon />
                  </button>
                </div>
              </div>

              {/* 1) 표지 이미지 */}
              <div className="field">
                <label>표지 이미지</label>
                {book.cover ? (
                  <div className="cover-box">
                    <label className="cover-box__img" title="클릭하면 이미지 변경">
                      <img src={book.cover} alt="" />
                      <span className="cover-box__overlay">이미지 변경</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        hidden
                        onChange={(e) => {
                          handleCover(book.id, e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      className="cover-box__del"
                      title="이미지 삭제"
                      onClick={() =>
                        updateBook(book.id, { cover: null, coverTransform: undefined })
                      }
                    >
                      <TrashIcon />
                    </button>
                  </div>
                ) : (
                  <label className="cover-drop" title="이미지 선택">
                    <span className="cover-drop__title">파일 선택</span>
                    <span className="cover-drop__hint">(jpg/png/webp)</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      hidden
                      onChange={(e) => {
                        handleCover(book.id, e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}
                {book.cover && (
                  <button
                    type="button"
                    className="cover-reset"
                    onClick={() =>
                      updateBook(book.id, { coverTransform: { scale: 1, x: 0, y: 0 } })
                    }
                    title="미리보기에서 조정한 표지 위치/크기를 초기화"
                  >
                    표지 위치·크기 초기화
                  </button>
                )}
              </div>

              {/* 2) 카테고리 */}
              <div className="field">
                <label>카테고리</label>
                <textarea
                  rows={2}
                  value={book.category}
                  placeholder={'카테고리를 입력해주세요.\n줄바꿈은 그대로 미리보기에 반영됩니다.'}
                  onChange={(e) => updateBook(book.id, { category: e.target.value })}
                />
              </div>

              {/* 3) 제목 */}
              <div className="field">
                <label>제목</label>
                <input
                  type="text"
                  value={book.title}
                  placeholder="도서 제목을 입력해주세요."
                  onChange={(e) => updateBook(book.id, { title: e.target.value })}
                />
              </div>

              {/* 4) 소개 문구 */}
              <div className="field">
                <label>소개 문구</label>
                <textarea
                  rows={3}
                  value={book.description}
                  placeholder={'도서 소개 문구를 입력해주세요.\n줄바꿈은 그대로 미리보기에 반영됩니다.'}
                  onChange={(e) => updateBook(book.id, { description: e.target.value })}
                />
              </div>
            </fieldset>
          </div>
        ))}

        {/* 초등 ↔ 중등 복제 */}
        <div className="copy-row">
          <button
            type="button"
            onClick={copySelectedToOther}
            disabled={selected.size === 0}
          >
            선택 {selected.size}권 → {otherLabel}(으)로 복제
          </button>
          <button type="button" onClick={copyAllToOther}>
            전체 도서 → {otherLabel}(으)로 복제
          </button>
        </div>
        {notice && <p className="panel__notice">{notice}</p>}
      </section>

      {/* ── 데이터 관리 ────────────────────────── */}
      <section className="panel__section">
        <h2>데이터</h2>
        <p className="panel__hint">
          작업 임시저장(현재 탭):{' '}
          {saveStatus === 'saved' && <span className="ok">저장됨</span>}
          {saveStatus === 'saving' && <span>저장 중…</span>}
          {saveStatus === 'error' && (
            <span className="bad">용량 초과 — JSON으로 백업해 주세요</span>
          )}
          <br />
          탭을 닫거나 링크로 새로 들어오면 빈 화면으로 시작합니다. 작업을
          보관하려면 JSON으로 내보내 주세요.
        </p>
        <div className="button-row">
          <button type="button" onClick={() => exportJson(data)}>
            JSON 내보내기
          </button>
          <button type="button" onClick={() => jsonInputRef.current?.click()}>
            JSON 불러오기
          </button>
          <input
            ref={jsonInputRef}
            type="file"
            accept="application/json"
            hidden
            onChange={(e) => {
              handleImportJson(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => {
              if (window.confirm('입력한 내용을 모두 지우고 처음 상태로 초기화할까요?')) {
                onChange(createDefaultData());
              }
            }}
          >
            전체 초기화
          </button>
        </div>
      </section>

      <button
        type="button"
        className="export-button"
        onClick={onExportJpeg}
        disabled={exporting}
      >
        {exporting ? '이미지 생성 중…' : 'JPG로 저장'}
      </button>
    </aside>
  );
}
