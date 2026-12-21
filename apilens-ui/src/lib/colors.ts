// status별 색상 매핑 · 색 미러.
// - 시맨틱 컬러 단일 출처는 src/index.css @theme. (NFR-05)
// - 이 파일의 *_HEX 는 SVG 속성 · Recharts 처럼 클래스를 못 쓰는 자리를 위한 미러일 뿐이다.
//   [R34 · DD-R34-17] hex 는 index.css 와 이 파일 두 곳에만 둔다 · 값이 같은지는 test/colors.test.ts(DT-R34-11)가 잰다.
import type { HealthStatus, TraceSummary } from '../types/api';

export type StatusColorKey = 'ok' | 'error' | 'slow';

/** 1초 초과 trace는 'slow'로 분류. 서버 `TraceQueryService.SLOW_THRESHOLD_MS` 와 같은 값(DD-R34-12 · 두 곳 경계 시험). */
export const SLOW_THRESHOLD_MS = 1000;

/** index.css @theme 의 --color-status-ok · -error · -slow 와 일치해야 하는 미러. */
export const STATUS_HEX: Record<StatusColorKey, string> = {
  ok:    '#7D8792',
  error: '#D4281C',
  slow:  '#B86A00',
};

/**
 * [R34 · 부록 A1.5 · 정정 screen:DVS-R34-8] 잉크색 — index.css `--color-stone-900` 미러.
 * 쓰는 쪽 = Trace 그래프의 보통 선(`EDGE_STROKE_INK = INK_HEX`)만. HTML 요소는 `text-stone-900` 클래스를 쓴다.
 */
export const INK_HEX = '#12161C';

/**
 * [R35 · DD-R35-19] 「주의」 한 벌 · 강조 미러 — index.css `--color-caution-*` · `--color-accent` 와 같은 값.
 * HTML 요소는 토큰 클래스(bg-caution-bg · bg-accent 등)를 쓰고, 이 미러는 클래스를 못 쓰는 자리만 쓴다.
 */
export const CAUTION_HEX: Readonly<{ bg: string; line: string; fg: string }> = {
  bg:   '#FFF6E5',
  line: '#B86A00',
  fg:   '#5F3400',
};
export const ACCENT_HEX = '#0B7A6B';

/**
 * [R34 · 부록 A1.5] 산점도(Recharts) 중성색 — stone 200 · 300 · 400 · 500 미러(의미색 아님).
 * grid = 눈금 칸 선 · guide = 가로세로 안내선 · axis = 축 선 · tick = 축 눈금 글자.
 */
export const CHART_HEX: Readonly<{ grid: string; guide: string; axis: string; tick: string }> = {
  grid:  '#D3D8DE',
  guide: '#C3C9D1',
  axis:  '#7D8792',
  tick:  '#4A5360',
};

/**
 * trace 1건의 시맨틱 색상 키 결정.
 *
 * 우선순위: ERROR/hasError → error / 1000ms 초과 → slow / 그 외 → ok.
 * status는 'OK' | 'ERROR' (HTTP status code 아님).
 */
export function statusColorKey(
  trace: Pick<TraceSummary, 'status' | 'durationMs'> & { hasError?: boolean },
): StatusColorKey {
  if (trace.status === 'ERROR' || trace.hasError) return 'error';
  if (trace.durationMs > SLOW_THRESHOLD_MS) return 'slow';
  return 'ok';
}

/**
 * [R10] AC-06-3 — health 신호등 토큰 hex 미러.
 *
 * 기존 STATUS_HEX (trace status 3종) 와 의도 분리. index.css @theme `--color-health-*` 4 토큰과 값 일치 의무.
 * [R34 · UQ-R34-4] 네 값은 사용자 결정(시안 값)으로 바뀌었다 — 키 · 뜻 그대로. 바꾼 날 2026-12-18 · 옛 값 넷 `#22C55E` · `#F59E0B` · `#EF4444` · `#A8A29E`.
 */
export const STATUS_HEX_HEALTH: Record<HealthStatus, string> = {
  active:   '#0B7A6B', // --color-health-active (정상)
  stale:    '#B86A00', // --color-health-stale  (지연)
  inactive: '#D4281C', // --color-health-inactive (끊김)
  never:    '#7D8792', // --color-health-never  (대기 · status-idle 와 값 같음 / 의도 분리)
};

/**
 * [Phase H] SH-18 — 색만으로 표현 금지 (impeccable a11y).
 * dot 색 + 한글 라벨 + aria-label 3중 의무. CSS dot 만 그리지 말 것.
 */
export const STATUS_LABEL_KO: Record<HealthStatus, string> = {
  active:   '정상',
  stale:    '지연',
  inactive: '끊김',
  never:    '대기',
};
