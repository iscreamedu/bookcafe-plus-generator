/**
 * 규칙 기반 맞춤법·띄어쓰기 점검.
 *
 * 서버 없이 브라우저에서만 동작하는 정적 사이트라, 형태소 분석이 필요한 "완전한" 맞춤법 검사는 할 수 없습니다.
 * 대신 어린이 도서 소개 문구에서 자주 틀리는 표현을 **오탐이 거의 없는 규칙**으로만 잡아냅니다.
 * (확실하지 않은 표현은 건드리지 않는 것이 원칙입니다.)
 */

export type ProofField = 'title' | 'description' | 'category';
export type ProofKind = 'spelling' | 'spacing' | 'format';

export interface ProofMatch {
  kind: ProofKind;
  /** 필드 텍스트 안의 구간 [start, end) */
  start: number;
  end: number;
  original: string;
  replacement: string;
  message: string;
}

// ───────────────────────── 한글 낱자 보조 ─────────────────────────

const isHangulSyllable = (ch: string | undefined): ch is string => {
  if (!ch) return false;
  const c = ch.charCodeAt(0);
  return c >= 0xac00 && c <= 0xd7a3;
};
/** 받침 인덱스 (0 = 받침 없음, 8 = ㄹ, 4 = ㄴ …) */
const finalOf = (ch: string): number => (ch.charCodeAt(0) - 0xac00) % 28;
const hasFinal = (ch: string | undefined) => isHangulSyllable(ch) && finalOf(ch) !== 0;
const FINAL_RIEUL = 8;
/** 관형형 "-ㄹ"(할, 갈 …) 또는 "-을" 로 끝나는 글자인지 */
const isRieulEnding = (ch: string | undefined) =>
  isHangulSyllable(ch) && (finalOf(ch) === FINAL_RIEUL || ch === '을');

/** 관형형 어미(-ㄴ, -ㄹ, -는, -던)로 끝나는 글자 (한, 할, 그럴, 하는, 하던 …) */
const isAdnominalEnding = (ch: string) =>
  isHangulSyllable(ch) && (finalOf(ch) === 4 || finalOf(ch) === FINAL_RIEUL);
/** ㄴ/ㄹ 받침이지만 뒤의 '것'과 한 낱말을 이루는 경우 (별것, 날것) */
const NOUN_EXCEPTIONS = new Set(['별', '날']);

// ───────────────────────── 규칙 정의 ─────────────────────────

interface Rule {
  kind: ProofKind;
  fields: ProofField[];
  rx: RegExp; // 반드시 g 플래그
  /** 매칭 → [교정문, 설명] 또는 null(건너뜀) */
  fix: (m: RegExpExecArray, text: string) => [string, string] | null;
}

const BOTH: ProofField[] = ['title', 'description'];
const DESC: ProofField[] = ['description'];

/** 단어 단위 오타 사전 (원문 → 교정문). 한글이 앞뒤로 더 붙어도 같은 오타이므로 부분 일치 */
const SPELLING_DICT: [string, string][] = [
  ['몇일', '며칠'],
  ['웬지', '왠지'],
  ['왠만', '웬만'],
  ['왠일', '웬일'],
  ['희안', '희한'],
  ['금새', '금세'],
  ['일일히', '일일이'],
  ['번번히', '번번이'],
  ['곰곰히', '곰곰이'],
  ['틈틈히', '틈틈이'],
  ['깨끗히', '깨끗이'],
  ['설겆이', '설거지'],
  ['어의없', '어이없'],
  ['역활', '역할'],
  ['오랫만', '오랜만'],
  ['어떻해', '어떡해'],
  ['설레임', '설렘'],
  ['헤매이', '헤매'],
  ['있슴', '있음'],
  ['없슴', '없음'],
  ['읍니다', '습니다'],
  ['뵈요', '봬요'],
  ['할려고', '하려고'],
  ['볼려고', '보려고'],
];

const escapeRx = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const RULES: Rule[] = [
  // ── 맞춤법: 오타 사전 ─────────────────────────────
  ...SPELLING_DICT.map(
    ([wrong, right]): Rule => ({
      kind: 'spelling',
      fields: BOTH,
      rx: new RegExp(escapeRx(wrong), 'g'),
      fix: () => [right, `'${wrong}' → '${right}'`],
    }),
  ),

  // ── 맞춤법: 되/돼 ────────────────────────────────
  {
    kind: 'spelling',
    fields: BOTH,
    rx: /되(요|서)(?![가-힣])/g,
    fix: (m) => [`돼${m[1]}`, `'되${m[1]}' → '돼${m[1]}' ('되어'의 준말은 '돼')`],
  },
  {
    kind: 'spelling',
    fields: BOTH,
    rx: /됬/g,
    fix: () => ['됐', "'됬' → '됐'"],
  },

  // ── 맞춤법: -ㄹ게 ────────────────────────────────
  {
    kind: 'spelling',
    fields: DESC,
    rx: /([가-힣])께(요?)(?![가-힣])/g,
    fix: (m) =>
      finalOf(m[1]) === FINAL_RIEUL ? [`${m[1]}게${m[2]}`, `'${m[1]}께${m[2]}' → '${m[1]}게${m[2]}'`] : null,
  },

  // ── 맞춤법: 에요 / 예요 / 이에요 ───────────────────
  // 받침 없는 말 + 에요 → 예요 (이야기에요 → 이야기예요). '이'·'아니'는 서술격 조사 '이에요'/'아니에요'라 제외
  {
    kind: 'spelling',
    fields: BOTH,
    rx: /([가-힣])에요(?![가-힣])/g,
    fix: (m, text) => {
      const prev = m[1];
      if (hasFinal(prev)) return null; // 받침 뒤 '에요'는 '이에요'의 준 형태로 쓰이지 않음 → 건드리지 않음
      if (prev === '이') return null; // 책이에요
      if (prev === '니' && text[m.index - 1] === '아') return null; // 아니에요
      return [`${prev}예요`, `'${prev}에요' → '${prev}예요'`];
    },
  },
  // 받침 있는 말 + 예요 → 이에요 (책예요 → 책이에요)
  {
    kind: 'spelling',
    fields: BOTH,
    rx: /([가-힣])예요(?![가-힣])/g,
    fix: (m) => (hasFinal(m[1]) ? [`${m[1]}이에요`, `'${m[1]}예요' → '${m[1]}이에요'`] : null),
  },
  // ── 띄어쓰기 ────────────────────────────────────
  // 할수있다 / 할 수있다 / 할수 있다 → 할 수 있다
  {
    kind: 'spacing',
    fields: DESC,
    rx: /([가-힣])\s*수\s*(있|없)/g,
    fix: (m) => {
      if (!isRieulEnding(m[1])) return null;
      const fixed = `${m[1]} 수 ${m[2]}`;
      return fixed === m[0] ? null : [fixed, `'${m[0]}' → '${fixed}' ('수'는 띄어 씀)`];
    },
  },
  // 할수밖에 / 할 수 밖에 → 할 수밖에
  {
    kind: 'spacing',
    fields: DESC,
    rx: /([가-힣])\s*수\s*밖에/g,
    fix: (m) => {
      if (!isRieulEnding(m[1])) return null;
      const fixed = `${m[1]} 수밖에`;
      return fixed === m[0] ? null : [fixed, `'${m[0]}' → '${fixed}'`];
    },
  },
  // 그럴것같다 / 것같다 → 그럴 것 같다 / 것 같다
  {
    kind: 'spacing',
    fields: DESC,
    rx: /([가-힣])?것같/g,
    fix: (m) => {
      const prev = m[1];
      const spacePrev = !!prev && isAdnominalEnding(prev) && !NOUN_EXCEPTIONS.has(prev);
      const fixed = `${prev ? (spacePrev ? `${prev} ` : prev) : ''}것 같`;
      return fixed === m[0] ? null : [fixed, `'${m[0]}' → '${fixed}' ('것'은 띄어 씀)`];
    },
  },
  // 하는것이 / 그럴것이 → 하는 것이 (관형형 + 것)
  {
    kind: 'spacing',
    fields: DESC,
    rx: /([가-힣])것(?=[이은을도으과만\s.,!?]|$)/g,
    fix: (m) =>
      isAdnominalEnding(m[1]) && !NOUN_EXCEPTIONS.has(m[1])
        ? [`${m[1]} 것`, `'${m[1]}것' → '${m[1]} 것' ('것'은 띄어 씀)`]
        : null,
  },
  // 할때 → 할 때 ('때문'은 제외)
  {
    kind: 'spacing',
    fields: DESC,
    rx: /([가-힣])때(?!문)(?=[\s,.!?가-힣]|$)/g,
    fix: (m, text) => {
      const prev = m[1];
      const ok = isRieulEnding(prev) || prev === '는' || prev === '던';
      if (!ok) return null;
      // '때' 뒤에 한글이 바로 이어지면 다른 낱말일 수 있어 조사만 허용
      const next = text.slice(m.index + m[0].length, m.index + m[0].length + 1);
      if (isHangulSyllable(next) && !'는도에마다가를'.includes(next)) return null;
      return [`${prev} 때`, `'${prev}때' → '${prev} 때'`];
    },
  },
  // 하지않다 → 하지 않다
  {
    kind: 'spacing',
    fields: DESC,
    rx: /지않/g,
    fix: () => ['지 않', "'지않' → '지 않'"],
  },
  // 안돼 → 안 돼
  {
    kind: 'spacing',
    fields: DESC,
    rx: /안돼/g,
    fix: () => ['안 돼', "'안돼' → '안 돼'"],
  },
  // 뿐만아니라 → 뿐만 아니라
  {
    kind: 'spacing',
    fields: DESC,
    rx: /뿐만아니라/g,
    fix: () => ['뿐만 아니라', "'뿐만아니라' → '뿐만 아니라'"],
  },
  // 에도불구하고 → 에도 불구하고
  {
    kind: 'spacing',
    fields: DESC,
    rx: /([가-힣]에도)불구하고/g,
    fix: (m) => [`${m[1]} 불구하고`, `'${m[1]}불구하고' → '${m[1]} 불구하고'`],
  },
  // 두개 / 한권 → 두 개 / 한 권 (수 관형사 + 단위 명사)
  {
    kind: 'spacing',
    fields: DESC,
    rx: /(?<![가-힣])(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)(권|개|명|마리)(?=[의이가은는을를로으씩만도에와과]|[^가-힣]|$)/g,
    fix: (m) => [`${m[1]} ${m[2]}`, `'${m[0]}' → '${m[1]} ${m[2]}' (단위 명사는 띄어 씀)`],
  },
  // 몇개 / 몇권 → 몇 개 / 몇 권
  {
    kind: 'spacing',
    fields: DESC,
    rx: /(?<![가-힣])몇(개|권|명|살|달|년|월|일|마리|장|곳)(?=[의이가은는을를로으씩만도에와과]|[^가-힣]|$)/g,
    fix: (m) => (m[1] === '일' ? null : [`몇 ${m[1]}`, `'${m[0]}' → '몇 ${m[1]}'`]),
  },

  // ── 표기(공백·문장부호) ──────────────────────────
  // 연속 공백
  {
    kind: 'format',
    fields: BOTH,
    rx: /(?<=\S) {2,}(?=\S)/g,
    fix: () => [' ', '연속된 공백을 하나로'],
  },
  // 문장부호 앞 공백
  {
    kind: 'format',
    fields: DESC,
    rx: /(?<=[가-힣A-Za-z0-9]) +([,.!?])/g,
    fix: (m) => [m[1], `'${m[1]}' 앞 공백 제거`],
  },
  // 쉼표·마침표·물음표·느낌표 뒤 공백 누락 (한글 사이만, 소수점·천 단위는 건드리지 않음)
  {
    kind: 'format',
    fields: DESC,
    rx: /([가-힣])([,.!?])(?=[가-힣])/g,
    fix: (m) => [`${m[1]}${m[2]} `, `'${m[2]}' 뒤에 공백 추가`],
  },
  // 괄호 안쪽 공백
  {
    kind: 'format',
    fields: BOTH,
    rx: /\( +| +\)/g,
    fix: (m) => [m[0].trim(), '괄호 안쪽 공백 제거'],
  },
];

// ───────────────────────── 점검 실행 ─────────────────────────

/** 문장 끝 부호로 인정하는 글자 */
const ENDING_MARKS = /[.!?…~)”’"'」』]$/;

/** 한 필드의 텍스트를 점검해 교정 후보를 반환 (겹치면 앞선 것만 유지) */
export function proofread(field: ProofField, text: string): ProofMatch[] {
  if (!text) return [];
  const found: ProofMatch[] = [];

  for (const rule of RULES) {
    if (!rule.fields.includes(field)) continue;
    const rx = new RegExp(rule.rx.source, rule.rx.flags);
    let m: RegExpExecArray | null;
    while ((m = rx.exec(text))) {
      if (m[0] === '') {
        rx.lastIndex++;
        continue;
      }
      const res = rule.fix(m, text);
      if (!res) continue;
      const [replacement, message] = res;
      if (replacement === m[0]) continue;
      found.push({
        kind: rule.kind,
        start: m.index,
        end: m.index + m[0].length,
        original: m[0],
        replacement,
        message,
      });
    }
  }

  // 앞쪽부터, 겹치는 것은 먼저 찾은 쪽만
  found.sort((a, b) => a.start - b.start || b.end - a.end);
  const out: ProofMatch[] = [];
  let lastEnd = -1;
  for (const f of found) {
    if (f.start < lastEnd) continue;
    out.push(f);
    lastEnd = f.end;
  }

  // 소개 문구 앞뒤 공백 / 문장 끝 부호
  if (field === 'description') {
    const trimmedEnd = text.replace(/\s+$/, '');
    const body = trimmedEnd.trim();
    const needDot = !!body && !ENDING_MARKS.test(body);
    if (trimmedEnd.length !== text.length) {
      // 끝 공백은 지우되, 마침표가 필요하면 한 번에 '.'으로 바꿈
      out.push({
        kind: 'format',
        start: trimmedEnd.length,
        end: text.length,
        original: text.slice(trimmedEnd.length),
        replacement: needDot ? '.' : '',
        message: needDot ? "끝 공백 제거 + 문장 끝에 '.' 추가" : '끝의 공백 제거',
      });
    } else if (needDot) {
      out.push({
        kind: 'format',
        start: text.length,
        end: text.length,
        original: '',
        replacement: '.',
        message: "문장이 마침표 없이 끝납니다 → 끝에 '.' 추가",
      });
    }
    const lead = text.length - text.replace(/^\s+/, '').length;
    if (lead > 0) {
      out.unshift({
        kind: 'format',
        start: 0,
        end: lead,
        original: text.slice(0, lead),
        replacement: '',
        message: '앞의 공백 제거',
      });
    }
  } else if (field === 'title') {
    const lead = text.length - text.replace(/^\s+/, '').length;
    const tail = text.length - text.replace(/\s+$/, '').length;
    if (lead > 0) {
      out.unshift({ kind: 'format', start: 0, end: lead, original: text.slice(0, lead), replacement: '', message: '앞의 공백 제거' });
    }
    if (tail > 0) {
      out.push({ kind: 'format', start: text.length - tail, end: text.length, original: text.slice(text.length - tail), replacement: '', message: '끝의 공백 제거' });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

/** 교정 후보를 텍스트에 적용 (뒤에서부터 치환해 위치가 밀리지 않게) */
export function applyMatches(text: string, matches: ProofMatch[]): string {
  let out = text;
  for (const m of [...matches].sort((a, b) => b.start - a.start)) {
    out = out.slice(0, m.start) + m.replacement + out.slice(m.end);
  }
  return out;
}
