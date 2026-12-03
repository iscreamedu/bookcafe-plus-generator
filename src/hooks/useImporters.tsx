import { useRef, useState, type ReactNode } from 'react';
import type { PageData, SchoolType } from '../types';
import { SCHOOL_LABEL, otherSchoolType } from '../types';
import { readCoverFile } from '../utils/imageFile';
import { importJson } from '../utils/exportImage';
import { parsePptx, type PptImportResult } from '../utils/pptImport';
import { applyPptPlan, planPptImport, type PptApplyMode, type PptPlan } from '../utils/pptApply';
import { naturalCompare } from '../utils/coverMatch';
import { bookHasContent } from '../utils/sampleData';
import PptImportDialog from '../components/PptImportDialog';
import CoverBatchDialog, { type BatchFile } from '../components/CoverBatchDialog';
import type { Notify } from './useNotices';

interface Args {
  data: PageData;
  setData: (next: PageData) => void;
  notify: Notify;
}

/**
 * 상단바의 불러오기 3종(PPT 기획서 / 이미지 파일 / 작업파일 JSON)을 처리.
 * 결과·오류 안내는 모두 notify(= 점검 패널)로 보낸다.
 */
export function useImporters({ data, setData, notify }: Args) {
  const pptInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const [ppt, setPpt] = useState<{
    fileName: string;
    result: PptImportResult;
    plan: PptPlan;
  } | null>(null);
  const [batch, setBatch] = useState<{ files: BatchFile[]; errors: string[] } | null>(null);
  /** 시간이 걸리는 작업 표시 문구 */
  const [busy, setBusy] = useState<string | null>(null);

  const type = data.schoolType;
  const other = otherSchoolType(type);
  const books = data.booksByType[type];

  /* ── PPT 기획서 ── */
  const handlePptFile = async (file: File | undefined) => {
    if (!file) return;
    if (/\.ppt$/i.test(file.name)) {
      notify('error', '구형 .ppt 파일은 지원하지 않습니다. PowerPoint에서 .pptx로 저장한 뒤 올려 주세요.');
      return;
    }
    try {
      setBusy('PPT 기획서를 읽는 중…');
      const result = await parsePptx(file);
      setPpt({ fileName: file.name, result, plan: planPptImport(result, type) });
    } catch (e) {
      console.error(e);
      notify('error', 'PPT 파일을 읽을 수 없습니다. 손상되지 않은 .pptx 파일인지 확인해 주세요.');
    } finally {
      setBusy(null);
    }
  };

  const applyPpt = (mode: PptApplyMode) => {
    if (!ppt) return;
    const next = applyPptPlan(data, ppt.result, ppt.plan, mode);
    // 현재 유형은 PPT에 없고 다른 유형만 있다면 그쪽 화면으로 전환
    if (!ppt.plan[type] && ppt.plan[other]) next.schoolType = other;
    setData(next);
    const parts = (['elementary', 'middle'] as SchoolType[])
      .filter((t) => ppt.plan[t])
      .map((t) => `${SCHOOL_LABEL[t]} ${ppt.plan[t]!.length}권`);
    notify('info', `PPT 기획서 내용을 반영했습니다: ${parts.join(', ')}`);
    setPpt(null);
  };

  /* ── 이미지 파일(원본 표지 일괄) ── */
  const handleImageFiles = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const files = Array.from(list);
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
        notify('error', errors[0] ?? '이미지를 읽을 수 없습니다.');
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
    setData({
      ...data,
      booksByType: { ...data.booksByType, [type]: nextBooks, [other]: nextOther },
    });
    notify('info', `${SCHOOL_LABEL[type]} 표지 ${Object.keys(map).length}권을 교체했습니다.`);
    setBatch(null);
  };

  /* ── 작업파일(JSON) ── */
  const handleJsonFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const next = await importJson(file);
      setData(next);
      const filled = (['elementary', 'middle'] as SchoolType[])
        .filter((t) => next.booksByType[t].some(bookHasContent))
        .map((t) => `${SCHOOL_LABEL[t]} ${next.booksByType[t].length}권`);
      notify(
        'info',
        `작업파일을 불러왔습니다${filled.length ? `: ${filled.join(', ')}` : ''}`,
      );
    } catch {
      notify('error', '작업파일(JSON)을 불러올 수 없습니다. 형식을 확인해 주세요.');
    }
  };

  const otherBooks = data.booksByType[other];
  const otherMatchCount = books.filter(
    (b) => b.title.trim() && otherBooks.some((o) => o.title.trim() === b.title.trim()),
  ).length;

  /** 숨김 파일 입력 3종 */
  const inputs: ReactNode = (
    <>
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
        ref={imageInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        hidden
        onChange={(e) => {
          handleImageFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={jsonInputRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          handleJsonFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </>
  );

  const dialogs: ReactNode = (
    <>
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
          otherLabel={SCHOOL_LABEL[other]}
          onApply={applyBatch}
          onClose={() => setBatch(null)}
        />
      )}
    </>
  );

  return {
    busy,
    inputs,
    dialogs,
    openPpt: () => pptInputRef.current?.click(),
    openImages: () => imageInputRef.current?.click(),
    openJson: () => jsonInputRef.current?.click(),
  };
}
