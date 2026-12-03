import { useEffect, useState, type ReactNode } from 'react';
import type { Book, PageData, SchoolType } from '../types';
import { MAX_BOOKS, MIN_BOOKS, SCHOOL_LABEL, otherSchoolType } from '../types';
import { emptyBook, newId, createDefaultData } from '../utils/sampleData';
import { readCoverFile } from '../utils/imageFile';
import type { CheckIssue } from '../utils/checkBooks';
import type { Notice, Notify } from '../hooks/useNotices';
import {
  ChevronRightIcon,
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
  CloseIcon,
  CopyIcon,
  DotsIcon,
  InfoIcon,
  LibraryIcon,
  TrashIcon,
} from './icons';
import CheckPanel from './CheckPanel';

interface Props {
  data: PageData;
  onChange: (next: PageData) => void;
  notify: Notify;
  notices: Notice[];
  onDismissNotice: (id: number) => void;
  onClearNotices: () => void;
  /** 진행 중인 작업 문구 */
  busy: string | null;
  /** 전체 초기화 시 호출 (불러오기 완료 표시 해제용) */
  onReset?: () => void;
}

/** 접기/펼치기 가능한 카드 키 */
const BASIC = 'basic';
const BOOKS = 'books';
const CHECK = 'check';

interface GroupProps {
  title: ReactNode;
  icon: ReactNode;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}

/** 홈키피키 정보 카드 형태의 접기/펼치기 그룹 */
function Group({ title, icon, open, onToggle, children }: GroupProps) {
  return (
    <section className={`grp${open ? ' is-open' : ''}`}>
      <div className="grp__sum">
        <button type="button" className="grp__toggle" onClick={onToggle} aria-expanded={open}>
          <span className="chev">
            <ChevronRightIcon size={16} />
          </span>
          <span className="ic">{icon}</span>
          <span className="grp__title">{title}</span>
        </button>
      </div>
      {open && <div className="grp__body">{children}</div>}
    </section>
  );
}

export default function ControlPanel({
  data,
  onChange,
  notify,
  notices,
  onDismissNotice,
  onClearNotices,
  busy,
  onReset,
}: Props) {
  /** 접힌 카드 키 집합 (기본: 모두 펼침) */
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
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

  const isOpen = (key: string) => !collapsed.has(key);
  const toggle = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const expand = (...keys: string[]) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      keys.forEach((k) => next.delete(k));
      return next;
    });

  /** 모든 패널 열기/닫기 */
  const allKeys = [BASIC, BOOKS, CHECK, ...books.map((b) => b.id)];
  const anyOpen = allKeys.some(isOpen);
  const toggleAll = () => setCollapsed(anyOpen ? new Set(allKeys) : new Set());

  // 편집 중인 유형이 바뀌면 선택 해제
  useEffect(() => setSelected(new Set()), [type]);

  // 도서 수가 바뀌면(복제·삭제 포함) 권수 입력값 동기화
  useEffect(() => setCountDraft(String(books.length)), [books.length, type]);

  // 안내가 새로 생기면 점검 패널을 펼쳐 바로 보이게 한다
  useEffect(() => {
    if (notices.length > 0 || busy) expand(CHECK);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notices[0]?.id, busy]);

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
   *  대상 목록 끝의 빈 입력폼 자리부터 채우고, 최대 권수까지 추가합니다. */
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
      notify('warn', `${otherLabel} 도서가 이미 최대 ${MAX_BOOKS}권이라 복제할 수 없습니다.`);
      return;
    }
    const toCopy = picked.slice(0, capacity).map((b) => ({ ...b, id: newId() }));
    const next = [...target.slice(0, insertPos), ...toCopy];
    // 기존 권수 설정보다 짧아지지 않도록 빈 폼으로 보충
    while (next.length < target.length && next.length < MAX_BOOKS) next.push(emptyBook());
    // 최소 권수 보장
    while (next.length < MIN_BOOKS) next.push(emptyBook());

    setBooks(next, other);
    setSelected(new Set());
    if (toCopy.length < picked.length) {
      notify(
        'warn',
        `${otherLabel} 최대 권수 제한으로 ${picked.length}권 중 ${toCopy.length}권만 복제했습니다.`,
      );
    } else {
      notify('info', `선택한 ${toCopy.length}권을 ${otherLabel} 도서로 복제했습니다.`);
    }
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
    notify('info', `${typeLabel} 도서 ${books.length}권 전체를 ${otherLabel}(으)로 복제했습니다.`);
  };

  const handleCover = async (id: string, file: File | undefined) => {
    if (!file) return;
    try {
      updateBook(id, { cover: await readCoverFile(file) });
    } catch (e) {
      notify('error', e instanceof Error ? e.message : '이미지 업로드에 실패했습니다.');
    }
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
        `.stage .pv-grid .pv-card[data-book-id="${issue.bookId}"]`,
      );
      if (card) {
        card.scrollIntoView({ block: 'center', behavior: 'smooth' });
        flash(card, 'pv-flash');
      }
    };
    // 접혀 있으면 펼친 뒤 이동
    expand(BOOKS, issue.bookId);
    if (issue.schoolType !== data.schoolType) {
      update({ schoolType: issue.schoolType });
      window.setTimeout(go, 250);
    } else {
      window.setTimeout(go, 60);
    }
  };

  const isOdd = books.length % 2 === 1;

  return (
    <aside className="panel">
      <div className="allbar">
        <button type="button" className="txtbtn" onClick={toggleAll}>
          {anyOpen ? <ChevronsDownUpIcon size={13} /> : <ChevronsUpDownIcon size={13} />}
          {anyOpen ? '모든 패널 닫기' : '모든 패널 열기'}
        </button>
      </div>

      {/* ── 기본 설정 ─────────────────────────── */}
      <Group
        title="기본 설정"
        icon={<InfoIcon size={18} />}
        open={isOpen(BASIC)}
        onToggle={() => toggle(BASIC)}
      >
        <div className="field">
          <span className="field__label">초·중등 선택</span>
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
          <label className="field" htmlFor="year">
            <span className="field__label">연도</span>
            <input
              id="year"
              type="number"
              min={2000}
              max={2100}
              value={data.year}
              onChange={(e) => update({ year: Number(e.target.value) })}
            />
          </label>
          <label className="field" htmlFor="month">
            <span className="field__label">월</span>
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
          </label>
          <label className="field" htmlFor="count">
            <span className="field__label">
              권수 ({MIN_BOOKS}~{MAX_BOOKS})
            </span>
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
          </label>
        </div>

        {isOdd && (
          <p className="grp__hint">
            홀수 권이므로 마지막 칸에 캐릭터가 배치됩니다. (말풍선 문구는 캐릭터 통이미지에 포함 —
            변경하려면 assets의 odd-figure.png 교체)
          </p>
        )}

        <div className="grp__foot">
          <button
            type="button"
            className="txtbtn danger"
            onClick={() => {
              if (window.confirm('입력한 내용을 모두 지우고 처음 상태로 초기화할까요?')) {
                onChange(createDefaultData());
                onReset?.();
                notify('info', '입력한 내용을 모두 초기화했습니다.');
              }
            }}
          >
            전체 초기화
          </button>
        </div>
      </Group>

      {/* ── 도서 정보 입력 ─────────────────────── */}
      <Group
        title={
          <>
            도서 정보 입력 · {typeLabel} <span className="grp__count">({books.length})</span>
          </>
        }
        icon={<LibraryIcon size={18} />}
        open={isOpen(BOOKS)}
        onToggle={() => toggle(BOOKS)}
      >
        {books.map((book, i) => {
          const open = isOpen(book.id);
          return (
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
              <fieldset className={`book-form${open ? ' is-open' : ''}`}>
                <div className="book-form__head">
                  {/* 드래그 핸들 (회색 박스 안, 체크박스 앞) */}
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
                  <input
                    type="checkbox"
                    className="book-form__check"
                    title={`${otherLabel} 복제 대상으로 선택`}
                    checked={selected.has(book.id)}
                    onChange={() => toggleSelect(book.id)}
                  />
                  <button
                    type="button"
                    className="book-form__toggle"
                    onClick={() => toggle(book.id)}
                    aria-expanded={open}
                  >
                    <span className="chev">
                      <ChevronRightIcon size={16} />
                    </span>
                    <span className="book-form__no">
                      {String(i + 1).padStart(2, '0')}. {book.title || '제목 없음'}
                    </span>
                  </button>
                  <div className="book-form__actions">
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => duplicateBook(i)}
                      disabled={books.length >= MAX_BOOKS}
                      title="복제"
                    >
                      <CopyIcon size={16} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => deleteBook(i)}
                      disabled={books.length <= MIN_BOOKS}
                      title="삭제"
                    >
                      <CloseIcon size={16} />
                    </button>
                  </div>
                </div>

                {open && (
                  <div className="book-form__body">
                    {/* 1) 표지 이미지 */}
                    <div className="field" id={`bf-${book.id}-cover`}>
                      <span className="field__label">표지 이미지</span>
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
                            <TrashIcon size={16} />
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
                      <span className="field__label">카테고리</span>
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
                      <span className="field__label">제목</span>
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
                      <span className="field__label">소개 문구</span>
                      <textarea
                        id={`bf-${book.id}-description`}
                        rows={3}
                        value={book.description}
                        placeholder={'도서 소개 문구를 입력해주세요.\n줄바꿈은 그대로 미리보기에 반영됩니다.'}
                        onChange={(e) => updateBook(book.id, { description: e.target.value })}
                      />
                    </div>
                  </div>
                )}
              </fieldset>
            </div>
          );
        })}

        {/* 초등 ↔ 중등 복제 */}
        <div className="copy-row">
          <button type="button" onClick={copySelectedToOther} disabled={selected.size === 0}>
            선택 {selected.size}권 → {otherLabel}(으)로 복제
          </button>
          <button type="button" onClick={copyAllToOther}>
            전체 도서 → {otherLabel}(으)로 복제
          </button>
        </div>
      </Group>

      {/* ── 점검 ──────────────────────────────── */}
      <CheckPanel
        data={data}
        onChange={onChange}
        onLocate={locate}
        notices={notices}
        onDismissNotice={onDismissNotice}
        onClearNotices={onClearNotices}
        busy={busy}
        open={isOpen(CHECK)}
        onToggle={() => toggle(CHECK)}
      />
    </aside>
  );
}
