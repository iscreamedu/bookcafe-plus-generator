import { useEffect, useRef, useState } from 'react';
import type { Book, PageData, SchoolType } from '../types';
import { MAX_BOOKS, MIN_BOOKS, SCHOOL_LABEL, otherSchoolType } from '../types';
import { emptyBook, newId, createDefaultData } from '../utils/sampleData';
import { readCoverFile } from '../utils/imageFile';
import { exportJson, importJson } from '../utils/exportImage';
import { parsePptx, type PptImportResult } from '../utils/pptImport';
import { applyPptPlan, planPptImport, type PptApplyMode, type PptPlan } from '../utils/pptApply';
import { naturalCompare } from '../utils/coverMatch';
import type { CheckIssue } from '../utils/checkBooks';
import { DotsIcon, CopyIcon, CloseIcon, TrashIcon } from './icons';
import CheckPanel from './CheckPanel';
import PptImportDialog from './PptImportDialog';
import CoverBatchDialog, { type BatchFile } from './CoverBatchDialog';

interface Props {
  data: PageData;
  onChange: (next: PageData) => void;
  onExportZip: () => void;
  onExportJpeg: () => void;
  exporting: boolean;
  saveStatus: 'saved' | 'saving' | 'error';
}

export default function ControlPanel({
  data,
  onChange,
  onExportZip,
  onExportJpeg,
  exporting,
  saveStatus,
}: Props) {
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const pptInputRef = useRef<HTMLInputElement>(null);
  const batchInputRef = useRef<HTMLInputElement>(null);
  /** PPT 불러오기: 파싱 결과 미리보기 창 */
  const [ppt, setPpt] = useState<{
    fileName: string;
    result: PptImportResult;
    plan: PptPlan;
  } | null>(null);
  /** 표지 일괄 추가: 읽어 둔 이미지 목록 창 */
  const [batch, setBatch] = useState<{ files: BatchFile[]; errors: string[] } | null>(null);
  /** 시간이 걸리는 작업 표시 문구 */
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** 자료 불러오기(PPT·표지) 결과 안내 */
  const [loadNotice, setLoadNotice] = useState<string | null>(null);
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

  /** PPT 선택 → 파싱 → 적용 전 미리보기 창 */
  const handlePptFile = async (file: File | undefined) => {
    if (!file) return;
    if (/\.ppt$/i.test(file.name)) {
      setError('구형 .ppt 파일은 지원하지 않습니다. PowerPoint에서 .pptx로 저장한 뒤 올려 주세요.');
      return;
    }
    try {
      setError(null);
      setLoadNotice(null);
      setBusy('PPT를 읽는 중…');
      const result = await parsePptx(file);
      setPpt({ fileName: file.name, result, plan: planPptImport(result, type) });
    } catch (e) {
      console.error(e);
      setError('PPT 파일을 읽을 수 없습니다. 손상되지 않은 .pptx 파일인지 확인해 주세요.');
    } finally {
      setBusy(null);
    }
  };

  const applyPpt = (mode: PptApplyMode) => {
    if (!ppt) return;
    const next = applyPptPlan(data, ppt.result, ppt.plan, mode);
    // 현재 유형은 PPT에 없고 다른 유형만 있다면 그쪽 화면으로 전환
    if (!ppt.plan[type] && ppt.plan[other]) next.schoolType = other;
    onChange(next);
    const parts = (['elementary', 'middle'] as SchoolType[])
      .filter((t) => ppt.plan[t])
      .map((t) => `${SCHOOL_LABEL[t]} ${ppt.plan[t]!.length}권`);
    setLoadNotice(`PPT 내용을 반영했습니다: ${parts.join(', ')}`);
    setPpt(null);
  };

  /** 원본 표지 여러 장 선택 → 읽기 → 배정 확인 창 */
  const handleBatchFiles = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const files = Array.from(list);
    setError(null);
    setLoadNotice(null);
    setBusy(`표지 이미지 ${files.length}개를 읽는 중…`);
    try {
      const read = await Promise.all(
        files.map(async (f) => {
          try {
            return { name: f.name, dataUrl: await readCoverFile(f) } as BatchFile;
          } catch {
            return null;
          }
        }),
      );
      const ok = read
        .filter((r): r is BatchFile => r !== null)
        .sort((a, b) => naturalCompare(a.name, b.name));
      const errors = files
        .filter((_, i) => read[i] === null)
        .map((f) => `${f.name}: 읽을 수 없는 파일입니다. (JPG/PNG/WEBP만 가능)`);
      if (ok.length === 0) {
        setError(errors[0] ?? '이미지를 읽을 수 없습니다.');
        return;
      }
      setBatch({ files: ok, errors });
    } finally {
      setBusy(null);
    }
  };

  const applyBatch = (map: Record<string, string>, alsoOther: boolean) => {
    const titleOf = new Map(books.map((b) => [b.id, b.title.trim()]));
    const nextBooks = books.map((b) =>
      map[b.id] ? { ...b, cover: map[b.id], coverTransform: undefined } : b,
    );
    let nextOther = data.booksByType[other];
    if (alsoOther) {
      const byTitle = new Map<string, string>();
      Object.entries(map).forEach(([id, url]) => {
        const t = titleOf.get(id);
        if (t) byTitle.set(t, url);
      });
      nextOther = nextOther.map((o) => {
        const t = o.title.trim();
        return t && byTitle.has(t)
          ? { ...o, cover: byTitle.get(t)!, coverTransform: undefined }
          : o;
      });
    }
    onChange({
      ...data,
      booksByType: { ...data.booksByType, [type]: nextBooks, [other]: nextOther },
    });
    setLoadNotice(`표지 ${Object.keys(map).length}권을 교체했습니다.`);
    setBatch(null);
  };

  /** 점검 결과 → 입력칸/미리보기 위치로 이동 + 잠깐 강조 */
  const locate = (issue: CheckIssue) => {
    const flash = (el: Element | null, cls: string) => {
      if (!el) return;
      el.classList.add(cls);
      window.setTimeout(() => el.classList.remove(cls), 1800);
    };
    const go = () => {
      const el = document.getElementById(`bf-${issue.bookId}-${issue.field}`);
      if (el) {
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        (el as HTMLInputElement).focus?.({ preventScroll: true });
        flash(el.closest('.field') ?? el, 'is-flash');
      }
      const card = document.querySelector(
        `.pv-grid .pv-card[data-book-id="${issue.bookId}"]`,
      );
      if (card) {
        card.scrollIntoView({ block: 'center', behavior: 'smooth' });
        flash(card, 'pv-flash');
      }
    };
    if (issue.schoolType !== data.schoolType) {
      update({ schoolType: issue.schoolType });
      window.setTimeout(go, 200);
    } else {
      go();
    }
  };

  const isOdd = books.length % 2 === 1;
  const otherBooks = data.booksByType[other];
  const otherMatchCount = books.filter(
    (b) => b.title.trim() && otherBooks.some((o) => o.title.trim() === b.title.trim()),
  ).length;

  return (
    <aside className="panel">
      <h1 className="panel__logo">
        신규 도서 소개 페이지 <b>생성기</b>
      </h1>

      {error && <p className="panel__error">{error}</p>}

      {/* ── 자료 불러오기 ─────────────────────── */}
      <section className="panel__section">
        <h2>자료 불러오기</h2>
        <div className="load-buttons">
          <button type="button" onClick={() => pptInputRef.current?.click()} disabled={!!busy}>
            PPT 불러오기
            <small>기획 PPT의 월·도서 내용 반영</small>
          </button>
          <button type="button" onClick={() => batchInputRef.current?.click()} disabled={!!busy}>
            원본 표지 일괄 추가
            <small>{typeLabel} 도서 표지를 한 번에 교체</small>
          </button>
        </div>
        <input
          ref={pptInputRef}
          type="file"
          accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
          hidden
          onChange={(e) => {
            handlePptFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <input
          ref={batchInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          hidden
          onChange={(e) => {
            handleBatchFiles(e.target.files);
            e.target.value = '';
          }}
        />
        {busy && <p className="panel__hint">{busy}</p>}
        {loadNotice && <p className="panel__notice">{loadNotice}</p>}
      </section>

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
              <div className="field" id={`bf-${book.id}-cover`}>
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
                  id={`bf-${book.id}-category`}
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
                  id={`bf-${book.id}-title`}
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
                  id={`bf-${book.id}-description`}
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

      {/* ── 점검 ──────────────────────────────── */}
      <CheckPanel data={data} onChange={onChange} onLocate={locate} />

      <button
        type="button"
        className="export-button"
        onClick={onExportZip}
        disabled={exporting}
      >
        {exporting ? '파일 생성 중…' : 'ZIP으로 저장 (이미지 + JSON)'}
      </button>
      <button
        type="button"
        className="export-button--sub"
        onClick={onExportJpeg}
        disabled={exporting}
      >
        JPG 이미지만 저장
      </button>

      {ppt && (
        <PptImportDialog
          fileName={ppt.fileName}
          result={ppt.result}
          plan={ppt.plan}
          data={data}
          onApply={applyPpt}
          onClose={() => setPpt(null)}
        />
      )}
      {batch && (
        <CoverBatchDialog
          files={batch.files}
          errors={batch.errors}
          books={books}
          otherMatchCount={otherMatchCount}
          otherLabel={otherLabel}
          onApply={applyBatch}
          onClose={() => setBatch(null)}
        />
      )}
    </aside>
  );
}
