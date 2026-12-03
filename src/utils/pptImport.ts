import JSZip from 'jszip';
import type { Book, SchoolType } from '../types';
import { newId } from './sampleData';
import { readCoverBlob, type CropRect } from './imageFile';

/**
 * 기획 PPT(.pptx)에서 신규 도서 정보를 읽어오는 파서.
 *
 * 기획 PPT는 "화면 캡처 이미지 위에 텍스트 상자·표지 그림을 덮어씌운" 형태라
 * 표(table)처럼 정형화되어 있지 않습니다. 그래서 파일명이나 슬라이드 번호가 아니라
 * 슬라이드 안의 **위치와 겹침 순서(z-order)** 로 도서 카드를 복원합니다.
 *
 *  1) 표지 그림 = 도서 1권 (그림들의 가로·세로 군집으로 2열 카드 격자를 만든다)
 *  2) 표지 기준 위치로 역할 구분: 카테고리(우상단 리본) / 제목 / 소개 문구
 *  3) 같은 자리에 겹쳐 있는 이전 버전(수정 전) 텍스트·그림은 **나중에 그려진 것(위에 있는 것)** 이 유효
 *  4) 슬라이드 부제목("화면 구성안(… 초중등 공통 / 초등 / 중등)")으로 대상 유형 판별
 */

export type PptTarget = 'both' | SchoolType | 'unspecified';

export interface PptImportResult {
  year?: number;
  month?: number;
  /** 대상 유형별 도서 목록 (슬라이드 순서대로 이어 붙임) */
  books: Record<PptTarget, Book[]>;
  /** 사용자에게 알려 줄 참고 사항 */
  warnings: string[];
}

/** 표지 그림을 data URL로 바꾸는 함수 (테스트에서 대체 가능) */
export type CoverLoader = (
  bytes: Uint8Array,
  ext: string,
  crop: CropRect | null,
) => Promise<string | null>;

// ───────────────────────── XML 보조 ─────────────────────────

const NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const NS_P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

const parseXml = (xml: string): Document =>
  new DOMParser().parseFromString(xml, 'application/xml');

const childrenOf = (el: Element, ns: string, name: string): Element[] =>
  Array.from(el.children).filter((c) => c.localName === name && c.namespaceURI === ns);

const childOf = (el: Element | null | undefined, ns: string, name: string): Element | null =>
  el ? (childrenOf(el, ns, name)[0] ?? null) : null;

const num = (v: string | null): number => (v == null ? 0 : Number(v) || 0);

/** 부모 그룹 변환 (절대좌표 = 자식좌표 * s + t) */
interface Transform {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
}
const IDENTITY: Transform = { sx: 1, sy: 1, tx: 0, ty: 0 };

function groupTransform(parent: Transform, grpSpPr: Element | null): Transform {
  const xfrm = childOf(grpSpPr, NS_A, 'xfrm');
  const off = childOf(xfrm, NS_A, 'off');
  const ext = childOf(xfrm, NS_A, 'ext');
  const chOff = childOf(xfrm, NS_A, 'chOff');
  const chExt = childOf(xfrm, NS_A, 'chExt');
  if (!off || !ext || !chOff || !chExt) return parent;
  const cex = num(chExt.getAttribute('cx'));
  const cey = num(chExt.getAttribute('cy'));
  const gsx = cex ? num(ext.getAttribute('cx')) / cex : 1;
  const gsy = cey ? num(ext.getAttribute('cy')) / cey : 1;
  const gtx = num(off.getAttribute('x')) - num(chOff.getAttribute('x')) * gsx;
  const gty = num(off.getAttribute('y')) - num(chOff.getAttribute('y')) * gsy;
  return {
    sx: parent.sx * gsx,
    sy: parent.sy * gsy,
    tx: parent.sx * gtx + parent.tx,
    ty: parent.sy * gty + parent.ty,
  };
}

// ───────────────────────── 슬라이드 도형 수집 ─────────────────────────

interface Box {
  /** 슬라이드 내 그려지는 순서 (클수록 위에 놓임) */
  z: number;
  x: number;
  y: number;
  w: number;
  h: number;
}
interface TextItem extends Box {
  kind: 'text';
  lines: string[];
}
interface PicItem extends Box {
  kind: 'pic';
  embed: string;
  crop: CropRect | null;
}
type Item = TextItem | PicItem;

/** a:txBody → 문단·줄바꿈 단위의 줄 목록 (빈 줄 제외, 공백 정리) */
function textLines(sp: Element): string[] {
  const txBody = childOf(sp, NS_P, 'txBody');
  if (!txBody) return [];
  const lines: string[] = [];
  for (const p of childrenOf(txBody, NS_A, 'p')) {
    let cur = '';
    const flush = () => {
      const t = cur
        .replace(/[ 　]/g, ' ')
        .replace(/[​‌‍﻿]/g, '')
        .replace(/[ \t]+/g, ' ')
        .trim();
      if (t) lines.push(t);
      cur = '';
    };
    for (const node of Array.from(p.children)) {
      if (node.namespaceURI !== NS_A) continue;
      if (node.localName === 'br') flush();
      else if (node.localName === 'r' || node.localName === 'fld') {
        cur += childOf(node, NS_A, 't')?.textContent ?? '';
      }
    }
    flush();
  }
  return lines;
}

function readXfrm(
  spPr: Element | null,
  t: Transform,
): { x: number; y: number; w: number; h: number } | null {
  const xfrm = childOf(spPr, NS_A, 'xfrm');
  const off = childOf(xfrm, NS_A, 'off');
  const ext = childOf(xfrm, NS_A, 'ext');
  if (!off || !ext) return null;
  return {
    x: num(off.getAttribute('x')) * t.sx + t.tx,
    y: num(off.getAttribute('y')) * t.sy + t.ty,
    w: num(ext.getAttribute('cx')) * t.sx,
    h: num(ext.getAttribute('cy')) * t.sy,
  };
}

function collectItems(spTree: Element): Item[] {
  const items: Item[] = [];
  let z = 0;
  const walk = (container: Element, t: Transform) => {
    for (const el of Array.from(container.children)) {
      if (el.namespaceURI !== NS_P) continue;
      if (el.localName === 'grpSp') {
        walk(el, groupTransform(t, childOf(el, NS_P, 'grpSpPr')));
      } else if (el.localName === 'sp') {
        const box = readXfrm(childOf(el, NS_P, 'spPr'), t);
        const lines = textLines(el);
        z++;
        if (box && lines.length) items.push({ kind: 'text', z, lines, ...box });
      } else if (el.localName === 'pic') {
        const box = readXfrm(childOf(el, NS_P, 'spPr'), t);
        const blipFill = childOf(el, NS_P, 'blipFill');
        const blip = childOf(blipFill, NS_A, 'blip');
        const embed = blip?.getAttributeNS(NS_R, 'embed') ?? '';
        const src = childOf(blipFill, NS_A, 'srcRect');
        const crop: CropRect | null = src
          ? {
              l: num(src.getAttribute('l')) / 100000,
              t: num(src.getAttribute('t')) / 100000,
              r: num(src.getAttribute('r')) / 100000,
              b: num(src.getAttribute('b')) / 100000,
            }
          : null;
        z++;
        if (box && embed) items.push({ kind: 'pic', z, embed, crop, ...box });
      }
    }
  };
  walk(spTree, IDENTITY);
  return items;
}

/** 슬라이드의 모든 텍스트(위치 무관) — 부제목·연월 탐색용 */
function allSlideText(spTree: Element): string[] {
  const out: string[] = [];
  const walk = (container: Element) => {
    for (const el of Array.from(container.children)) {
      if (el.namespaceURI !== NS_P) continue;
      if (el.localName === 'grpSp') walk(el);
      else if (el.localName === 'sp') out.push(textLines(el).join(' '));
    }
  };
  walk(spTree);
  return out;
}

// ───────────────────────── 카드 격자 복원 ─────────────────────────

/** 1차원 값들을 간격(gap) 기준으로 군집화 (오름차순) */
function cluster1d(values: number[], gap: number): { center: number; members: number[] }[] {
  const order = values.map((_, i) => i).sort((a, b) => values[a] - values[b]);
  const groups: { center: number; members: number[] }[] = [];
  for (const i of order) {
    const last = groups[groups.length - 1];
    if (last && values[i] - values[last.members[last.members.length - 1]] <= gap) {
      last.members.push(i);
    } else {
      groups.push({ center: 0, members: [i] });
    }
  }
  for (const g of groups) {
    g.center = g.members.reduce((s, i) => s + values[i], 0) / g.members.length;
  }
  return groups;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

interface RawCard {
  cover: PicItem;
  category: string[] | null;
  title: string | null;
  description: string | null;
}

/** 한 슬라이드의 도서 카드들을 읽기 순서(행 → 열)로 복원 */
function extractCards(items: Item[]): RawCard[] {
  const pics = items.filter((i): i is PicItem => i.kind === 'pic');
  const texts = items.filter((i): i is TextItem => i.kind === 'text');

  // 표지 후보: 화면 캡처(큰 그림)나 아이콘(작은 그림)이 아닌 세로형 그림
  const covers = pics.filter(
    (p) =>
      p.w >= 200_000 &&
      p.w <= 1_600_000 &&
      p.h >= 400_000 &&
      p.h <= 1_800_000 &&
      p.h / p.w >= 0.9,
  );
  if (covers.length === 0) return [];

  // 슬라이드를 줄여서 붙여 넣은 경우를 대비한 배율 (표지 높이 ≈ 98만 EMU 기준)
  const s = Math.min(1.25, Math.max(0.8, median(covers.map((c) => c.h)) / 980_000));

  const cxs = covers.map((c) => c.x + c.w / 2);
  const cys = covers.map((c) => c.y + c.h / 2);
  const cols = cluster1d(cxs, 900_000 * s);
  const rows = cluster1d(cys, 900_000 * s);
  const colCenters = cols.map((c) => c.center);
  const rowCenters = rows.map((r) => r.center);
  const rowAnchors = rows.map((r) => Math.min(...r.members.map((i) => covers[i].y)));
  const pitch = colCenters.length > 1 ? colCenters[1] - colCenters[0] : 2_300_000 * s;

  const nearest = (centers: number[], v: number) => {
    let best = 0;
    centers.forEach((c, i) => {
      if (Math.abs(v - c) < Math.abs(v - centers[best])) best = i;
    });
    return best;
  };

  // 칸(slot)마다 가장 위에 그려진(z가 큰) 표지가 유효
  const cards = new Map<string, RawCard>();
  covers.forEach((cover, i) => {
    const key = `${nearest(rowCenters, cys[i])},${nearest(colCenters, cxs[i])}`;
    const cur = cards.get(key);
    if (!cur || cover.z > cur.cover.z) {
      cards.set(key, { cover, category: null, title: null, description: null });
    }
  });

  // 텍스트 상자를 칸·역할에 배정 (같은 칸·역할은 z가 큰 것이 유효)
  const bestZ = new Map<string, number>();
  const assign = (
    key: string,
    role: 'category' | 'title' | 'description',
    z: number,
    apply: (c: RawCard) => void,
  ) => {
    const card = cards.get(key);
    if (!card) return;
    const zKey = `${key}:${role}`;
    if ((bestZ.get(zKey) ?? -1) >= z) return;
    bestZ.set(zKey, z);
    apply(card);
  };

  const halfPitch = pitch / s / 2;
  for (const t of texts) {
    const cx = t.x + t.w / 2;
    // 소속 행: 표지 윗선 - 35만 EMU 이상 내려온 가장 아래쪽 행
    let row = -1;
    rowAnchors.forEach((a, i) => {
      if (t.y >= a - 350_000 * s) row = i;
    });
    if (row < 0) continue;
    const col = nearest(colCenters, cx);
    const dy = (t.y - rowAnchors[row]) / s;
    const dx = (cx - colCenters[col]) / s;
    const key = `${row},${col}`;

    if (dy >= -350_000 && dy < 650_000) {
      // 카테고리 리본: 카드 오른쪽 위. 표지 중앙에서 오른쪽으로 치우쳐 있고 글자가 짧다
      const flat = t.lines.join('');
      if (dx >= 450_000 && dx <= Math.max(1_300_000, halfPitch) && flat.length <= 12) {
        assign(key, 'category', t.z, (c) => (c.category = t.lines));
      }
    } else if (dy >= 850_000 && dy < 1_090_000) {
      if (Math.abs(dx) < halfPitch * 1.1) {
        assign(key, 'title', t.z, (c) => (c.title = t.lines.join(' ')));
      }
    } else if (dy >= 1_090_000 && dy < 1_800_000) {
      if (Math.abs(dx) < halfPitch * 1.2) {
        assign(key, 'description', t.z, (c) => (c.description = t.lines.join(' ')));
      }
    }
  }

  // 읽기 순서: 행 → 열
  return Array.from(cards.entries())
    .sort((a, b) => {
      const [ar, ac] = a[0].split(',').map(Number);
      const [br, bc] = b[0].split(',').map(Number);
      return ar - br || ac - bc;
    })
    .map(([, card]) => card);
}

// ───────────────────────── 텍스트 정리 ─────────────────────────

/**
 * 카테고리(리본) 표기 정리.
 * 리본이 좁아 2줄 표기가 기본이므로, 줄바꿈 없이 입력된 경우 자연스러운 위치에서 나눕니다.
 *  - "인문/교양" → "인문/\n교양",  "창작 동화" → "창작\n동화",  "세계명작" → "세계\n명작"
 *  - 3글자 이하는 그대로 ("역사")
 */
export function formatCategory(lines: string[]): string {
  const cleaned = lines.map((l) => l.trim()).filter(Boolean);
  if (cleaned.length > 1) return cleaned.join('\n');
  const one = cleaned[0] ?? '';
  if (!one) return '';
  if (one.includes('/') && !one.endsWith('/')) {
    const i = one.indexOf('/') + 1;
    return `${one.slice(0, i)}\n${one.slice(i).trim()}`;
  }
  if (/\s/.test(one)) return one.replace(/\s+/, '\n');
  if (one.length >= 4) {
    const mid = Math.ceil(one.length / 2);
    return `${one.slice(0, mid)}\n${one.slice(mid)}`;
  }
  return one;
}

const cleanText = (s: string) => s.replace(/\s+/g, ' ').trim();

// ───────────────────────── 메인 ─────────────────────────

const MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

/** 기본 표지 로더: 브라우저 캔버스로 크롭·축소 후 data URL 반환 */
export const defaultCoverLoader: CoverLoader = async (bytes, ext, crop) => {
  const mime = MIME_BY_EXT[ext.toLowerCase()];
  if (!mime) return null; // emf/wmf/gif 등 지원하지 않는 형식
  return readCoverBlob(new Blob([bytes], { type: mime }), crop);
};

/** 부제목 문구 → 대상 유형 */
export function detectTarget(label: string): PptTarget {
  if (!label) return 'unspecified';
  if (/공통|초\s*중\s*등|초등\s*[·/,&]\s*중등/.test(label)) return 'both';
  if (/중등/.test(label)) return 'middle';
  if (/초등/.test(label)) return 'elementary';
  return 'unspecified';
}

/** 슬라이드 파일 경로를 발표 순서대로 반환 */
async function orderedSlidePaths(zip: JSZip): Promise<string[]> {
  const fallback = Object.keys(zip.files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
  const presXml = await zip.file('ppt/presentation.xml')?.async('string');
  const relsXml = await zip.file('ppt/_rels/presentation.xml.rels')?.async('string');
  if (!presXml || !relsXml) return fallback;

  const rels = new Map<string, string>();
  for (const r of Array.from(parseXml(relsXml).getElementsByTagName('Relationship'))) {
    rels.set(r.getAttribute('Id') ?? '', r.getAttribute('Target') ?? '');
  }
  const ids = Array.from(parseXml(presXml).getElementsByTagNameNS(NS_P, 'sldId'));
  const ordered = ids
    .map((el) => rels.get(el.getAttributeNS(NS_R, 'id') ?? ''))
    .filter((t): t is string => !!t)
    .map((t) => (t.startsWith('/') ? t.slice(1) : `ppt/${t.replace(/^\.\//, '')}`));
  return ordered.length ? ordered : fallback;
}

export async function parsePptx(
  data: ArrayBuffer | Uint8Array | Blob,
  loadCover: CoverLoader = defaultCoverLoader,
): Promise<PptImportResult> {
  const zip = await JSZip.loadAsync(data);
  const result: PptImportResult = {
    books: { both: [], elementary: [], middle: [], unspecified: [] },
    warnings: [],
  };

  let titleSlideMonth: number | undefined;

  for (const path of await orderedSlidePaths(zip)) {
    const xml = await zip.file(path)?.async('string');
    if (!xml) continue;
    const spTree = parseXml(xml).getElementsByTagNameNS(NS_P, 'spTree')[0];
    if (!spTree) continue;

    const texts = allSlideText(spTree);

    // 연·월: "2026년 12월" 표기 (처음 발견한 것)
    if (result.year == null) {
      for (const t of texts) {
        const m = t.match(/(\d{4})\s*년\s*(\d{1,2})\s*월/);
        if (m) {
          result.year = Number(m[1]);
          result.month = Number(m[2]);
          break;
        }
      }
    }

    const cards = extractCards(collectItems(spTree));
    if (cards.length === 0) {
      // 표지 슬라이드의 "12월 신규 도서 소개" → 월 보조 정보
      for (const t of texts) {
        const m = t.match(/(\d{1,2})\s*월\s*신규/);
        if (m && titleSlideMonth == null) titleSlideMonth = Number(m[1]);
      }
      continue;
    }

    // 대상 유형: "화면 구성안(… 초중등 공통 / 초등 / 중등)" 부제목
    const target = detectTarget(texts.find((t) => /화면\s*구성안/.test(t)) ?? '');

    // 그림 관계(rId → 미디어 경로)
    const relPath = path.replace(/slides\/(slide\d+\.xml)$/, 'slides/_rels/$1.rels');
    const relXml = await zip.file(relPath)?.async('string');
    const targets = new Map<string, string>();
    if (relXml) {
      for (const r of Array.from(parseXml(relXml).getElementsByTagName('Relationship'))) {
        targets.set(r.getAttribute('Id') ?? '', r.getAttribute('Target') ?? '');
      }
    }

    for (const card of cards) {
      let cover: string | null = null;
      const rel = targets.get(card.cover.embed);
      if (rel) {
        const mediaPath = rel.startsWith('/')
          ? rel.slice(1)
          : `ppt/${rel.replace(/^\.\.\//, '')}`;
        const bytes = await zip.file(mediaPath)?.async('uint8array');
        if (bytes) {
          try {
            cover = await loadCover(bytes, mediaPath.split('.').pop() ?? '', card.cover.crop);
          } catch {
            cover = null;
          }
        }
      }
      result.books[target].push({
        id: newId(),
        category: card.category ? formatCategory(card.category) : '',
        cover,
        title: card.title ? cleanText(card.title) : '',
        description: card.description ? cleanText(card.description) : '',
      });
    }
  }

  if (result.month == null && titleSlideMonth != null) result.month = titleSlideMonth;
  if (result.month != null && titleSlideMonth != null && result.month !== titleSlideMonth) {
    result.warnings.push(
      `표지 슬라이드는 ${titleSlideMonth}월, 본문은 ${result.month}월로 표기되어 있습니다. 월을 확인해 주세요.`,
    );
  }
  return result;
}
