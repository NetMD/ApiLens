// [R34 · 설계 §5.2 · 부록 A4.1 · 정정 screen:DVS-R34-3 · 5] 대시보드 요약 줄 · 끊긴 요청 칸의 파생 값 — 순수 함수 한 묶음.
//   요약 세 칸 · 제목 · 칸 몸이 모두 이 함수들을 거친다(판정이 여러 곳에 흩어지지 않게 · 인라인 판정 0).
//   읽는 값은 전부 응답 계약 안이다 — errorCount · totalCount · slowCount(새 선택 칸) · 화면 꼬리표 requestKey([ApiLens/S-82]).
import type { ChartSlotStateId } from './chartSample';

/** 끊긴 요청 칸의 보이는 한도 = 칸 조회 `limit`(DD-R34-3 · UXD-R34-10). */
export const BROKEN_ROWS_MAX = 4;

/** 화면 꼬리표가 붙은 응답(대표 점 · 칸 조회) — 「지금 조건」의 응답인지 가른다. */
interface Tagged {
  requestKey: string;
}

/**
 * 요약 세 칸 · 제목이 숫자를 보여도 되는가(정정 screen:DVS-R34-3).
 * 401 · 차트 자리 오류(ST-09) 때는 react-query 가 남긴 옛 data 가 있어도 모름이다 — 옛 숫자를 보이지 않는다.
 */
export function isSummaryKnown(
  blocked: boolean,
  chartState: ChartSlotStateId,
  drawn: Tagged | undefined,
  viewKey: string,
): boolean {
  return !blocked && chartState !== 'ST-09' && drawn !== undefined && drawn.requestKey === viewKey;
}

/** 「1초 넘김」 칸 — 요약을 알고 응답에 `slowCount` 가 수로 있을 때만(옛 서버 = 칸 없음 → 그 칸만 모름). */
export function isSlowKnown(summaryKnown: boolean, drawn: { slowCount?: number | null } | undefined): boolean {
  return summaryKnown && typeof drawn?.slowCount === 'number';
}

/** 상태 필터가 OK 면 오류 칸 · 제목 · 끊긴 요청 칸을 가린다(DD-R34-6 · UXD-R34-8). */
export function isBrokenMasked(status: string | null): boolean {
  return status === 'OK';
}

/** 칸 몸 갈래 — 위에서 먼저 맞는 것 하나(설계 §5.2 칸 몸 + 정정 ①′). 일시 정지는 부르는 쪽이 얼린 입력을 넣는다(②). */
export type BrokenBodyKind = 'frame' | 'masked' | 'skeleton' | 'empty' | 'error' | 'rows';

export interface BrokenBodyInput {
  blocked: boolean;
  /** `chartSlotState()` 결과 — ST-09(차트 자리 오류)면 틀만(정정 screen:DVS-R34-5 · UXD-R34-11). */
  chartState: ChartSlotStateId;
  brokenMasked: boolean;
  summaryKnown: boolean;
  /** 그리는 대표 점 응답의 오류 건수(요약을 모르면 null). */
  drawnErrorCount: number | null;
  /** 칸 조회 오류(일시 정지 중에는 부르는 쪽이 false 를 넣는다 — 얼린 화면은 조회 오류를 안 본다). */
  brokenError: boolean;
  /** 칸 응답(일시 정지 중 = 얼린 응답 · 없으면 undefined). */
  broken: (Tagged & { traces: ReadonlyArray<unknown> }) | undefined;
  viewKey: string;
}

export function brokenBodyKind(i: BrokenBodyInput): BrokenBodyKind {
  if (i.blocked) return 'frame'; // ① 401
  if (i.chartState === 'ST-09') return 'frame'; // ①′ 차트 자리 오류 = 틀만
  if (i.brokenMasked) return 'masked'; // ③
  if (!i.summaryKnown) return 'skeleton'; // ④
  if (i.drawnErrorCount === 0) return 'empty'; // ⑤ 오류 0 — 칸 조회는 문지기가 닫아 0번
  if (i.brokenError) return 'error'; // ⑥
  // ⑦ 응답 없음 · 다른 조건의 응답(자리표시 데이터 포함 — 세대는 꼬리표가 거른다 · DD-R34-9 뒤집음).
  if (i.broken === undefined || i.broken.requestKey !== i.viewKey) return 'skeleton';
  return i.broken.traces.length === 0 ? 'empty' : 'rows'; // ⑧ 행이 0 이면 빈 문구(UC-R34-12)
}
