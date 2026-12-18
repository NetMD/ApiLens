// 역 크기 · 이름 줄 · 종류 클래스 · 꼬리말 — layout.ts(배치)와 SpanNode.tsx(그리기)가 함께 읽는 순수 함수(DOM 0).
// [R34 · DD-R34-21 · 부록 B1.1] 폭은 글자 칸 수로 어림한다(글꼴 측정 0 — 글꼴이 늦게 와도 배치가 안 바뀐다).
// 한계: 칸 계수 7.5 는 IBM Plex Mono 12.5px 한 칸의 어림이다. 실제 글자가 더 넓으면 줄 끝이 CSS 줄임표로 잘린다
//   — 틀려도 안전한 쪽(글자가 역 밖으로 안 나감 · 원문은 title 과 aria-label 에 남음).
// CLAUDE.md 「UI 디자인 철학」 인용: 「node duration은 시각적으로 강조 안 함」 — 역 크기는 걸린 시간을 읽지 않는다
//   (옛 결정 「걸린 시간으로 원 반지름」(F2 · 크기 함수 파일은 R34 에서 지움) → R34 노선도에서 글자 칸 수 폭으로 바뀜 · INV-R34-02).
import type { SpanDetail, SpanKind } from '../../types/api';
import { shortenOperation } from '../../lib/format';
import { CLIENT_LABEL_LINE_MAX_CHARS, fitTwoLines } from '../../lib/spanLabels';

export const NODE_H = 60;
export const NODE_MIN_W = 160;
export const NODE_MAX_W = 264;
export const MONO_CELL_PX = 7.5;
/** 테두리 2×2 + 좌우 여백 11×2 + 종류 점 12 + 틈 10 = 48 (끊긴 역은 테두리 3×2 + 여백 10×2 로 같은 48). */
export const PILL_CHROME_PX = 48;
export const BROKEN_GAP = 8;
export const BROKEN_BOX_W = 320;
export const BROKEN_BOX_MAX_H = 168;
/** 역 아래 줄 몫(덩이 높이 셈) = 18 — 254 셈에 쓰는 값이라 그대로 둔다. */
export const LOWER_LINE_H = 18;
/**
 * [R34 스모크 보충 · SM-R34-14] 아래 줄 위끝 = 알약 아래 9px(겹 고리 바깥 끝 7 + 틈 2 · 옛 값 2).
 * 줄(높이 16)은 알약 아래 9~25 — 끊긴 역 상자 위끝(아래 줄 있을 때 알약 아래 26 = 18 + 틈 8) 안쪽이라 254 · 168 · 틈 8 셈은 안 바뀐다.
 * 이웃 역 간격(nodesep 70)보다 작아 아래 역과도 안 겹친다.
 */
export const LOWER_LINE_TOP = 9;
/**
 * [R34 · DD-R34-22 정정(screen:DVS-R34-9)] 끊긴 역 덩이 높이 = 늘 254(= 60 + 18 + 8 + 168).
 * 아래 줄 유무와 무관 · 측정 0 · 갈래 0 — 아래 줄이 있어도 상자 아래끝이 덩이 밖으로 안 나간다.
 */
export const BROKEN_BLOCK_H = NODE_H + LOWER_LINE_H + BROKEN_GAP + BROKEN_BOX_MAX_H;

/** 이름 두 줄 — 지금 규칙 그대로(옮긴 자리: 옛 SpanNode 본문 `fitTwoLines` · `#` 기준 나눔). */
export function labelLines(span: SpanDetail): [string, string | null] {
  const shortened = shortenOperation(span.operationName);
  if (span.spanKind === 'CLIENT') return fitTwoLines(shortened, CLIENT_LABEL_LINE_MAX_CHARS);
  const hashIdx = shortened.indexOf('#');
  return hashIdx === -1 ? [shortened, null] : [shortened.substring(0, hashIdx), shortened.substring(hashIdx)];
}

/** 칸 수 — ASCII(코드 포인트 < 0x80) 1 · 그 밖 2(한글 · 줄임표 「…」 포함). */
export function cellCount(text: string): number {
  let n = 0;
  for (const ch of text) n += (ch.codePointAt(0) ?? 0) < 0x80 ? 1 : 2;
  return n;
}

export function pillWidth(span: SpanDetail): number {
  const [a, b] = labelLines(span);
  const cells = Math.max(cellCount(a), b === null ? 0 : cellCount(b));
  return Math.min(NODE_MAX_W, Math.max(NODE_MIN_W, Math.ceil(cells * MONO_CELL_PX) + PILL_CHROME_PX));
}

export interface NodeBox {
  width: number;
  height: number;
  pillWidth: number;
}

/** 배치에 넘기는 덩이 크기(본편 §6.3 표 · 정정 254) — 끊긴 역 = max(역 폭, 320) × 254. */
export function nodeBox(span: SpanDetail, broken: boolean): NodeBox {
  const pw = pillWidth(span);
  return broken
    ? { width: Math.max(pw, BROKEN_BOX_W), height: BROKEN_BLOCK_H, pillWidth: pw }
    : { width: pw, height: NODE_H, pillWidth: pw };
}

// 종류 클래스 — HTML 요소라 토큰 클래스를 쓴다(날 hex 0 · 본편 §4.3). Tailwind 가 소스에서 찾게 글자를 통째로 적는다.
const KIND_BORDER: Record<string, string> = {
  SERVER: 'border-span-server',
  INTERNAL: 'border-span-internal',
  DB: 'border-span-db',
  CLIENT: 'border-span-external',
  UI_EVENT: 'border-span-browser',
};
const KIND_DOT: Record<string, string> = {
  SERVER: 'bg-span-server',
  INTERNAL: 'bg-span-internal',
  DB: 'bg-span-db',
  CLIENT: 'bg-span-external',
  UI_EVENT: 'bg-span-browser',
};
/** 모르는 종류 = server 색(옛 fallback 갈래 그대로). */
export const spanKindBorderClass = (k: SpanKind | string): string => KIND_BORDER[k] ?? 'border-span-server';
export const spanKindDotClass = (k: SpanKind | string): string => KIND_DOT[k] ?? 'bg-span-server';

// [R34 · UC-R34-18~UC-R34-21 · BL-R34-08] 꼬리말 — 기획 글자 그대로 · 모르는 종류 = 「서비스 안」(갈래 수 고정 0).
const BROKEN_TAIL: Record<string, string> = {
  CLIENT: 'ERROR — 외부 호출에서 끊김',
  DB: 'ERROR — DB 에서 끊김',
  UI_EVENT: 'ERROR — 브라우저에서 끊김',
};
export const brokenTail = (k: SpanKind | string): string => BROKEN_TAIL[k] ?? 'ERROR — 서비스 안에서 끊김';
