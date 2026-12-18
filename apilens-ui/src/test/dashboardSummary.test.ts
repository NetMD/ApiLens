// 대시보드 요약 · 끊긴 요청 칸 파생 값(lib/dashboardSummary) — DT-R34-6 · AC-R34-02-3~8 · 02-11 · 03-2.
//   판정 시험: 모름 · 가림 · 칸 몸 갈래(위에서 먼저 맞는 것 하나) · 화면 쪽 1초 넘김 경계.
import { describe, expect, it } from 'vitest';
import {
  brokenBodyKind,
  isBrokenMasked,
  isSlowKnown,
  isSummaryKnown,
} from '../lib/dashboardSummary';
import type { BrokenBodyInput } from '../lib/dashboardSummary';
import { statusColorKey } from '../lib/colors';

const NOW = 'k-now';
const OLD = 'k-old';

describe('요약 줄 — 모름 · 가림', () => {
  it('knowsTheSummaryOnlyForTheCurrentConditionWithoutAuthOrChartError', () => {
    expect(isSummaryKnown(false, 'ST-02', { requestKey: NOW }, NOW)).toBe(true);
    expect(isSummaryKnown(false, 'ST-01', undefined, NOW)).toBe(false); // 첫 응답 전
    expect(isSummaryKnown(false, 'ST-12', { requestKey: OLD }, NOW)).toBe(false); // 다른 조건의 자리표시
    expect(isSummaryKnown(true, 'ST-10', { requestKey: NOW }, NOW)).toBe(false); // 401 — 옛 data 가 있어도
    expect(isSummaryKnown(false, 'ST-09', { requestKey: NOW }, NOW)).toBe(false); // 차트 오류 + 옛 data → 모름
  });

  it('knowsTheSlowCountOnlyWhenTheResponseCarriesIt', () => {
    expect(isSlowKnown(true, { slowCount: 0 })).toBe(true);
    expect(isSlowKnown(true, {})).toBe(false); // 옛 서버 — 칸 없음
    expect(isSlowKnown(true, { slowCount: null })).toBe(false);
    expect(isSlowKnown(false, { slowCount: 3 })).toBe(false);
  });

  it('masksOnlyForTheOkFilter', () => {
    expect(isBrokenMasked('OK')).toBe(true);
    expect(isBrokenMasked('ERROR')).toBe(false);
    expect(isBrokenMasked(null)).toBe(false);
  });

  it('countsSlowFromTheSameBoundaryRowsAsTheServer', () => {
    // 서버 DT-R34-1 과 같은 네 행 — 정상 999 · 1000 · 1001 + 오류 2000 → 넘김 1(정각은 안 셈 · 오류는 넘김 아님).
    const rows = [
      { status: 'OK' as const, durationMs: 999 },
      { status: 'OK' as const, durationMs: 1000 },
      { status: 'OK' as const, durationMs: 1001 },
      { status: 'ERROR' as const, durationMs: 2000 },
    ];
    expect(rows.filter((r) => statusColorKey(r) === 'slow')).toHaveLength(1);
  });
});

describe('끊긴 요청 칸 — 몸 갈래', () => {
  const base: BrokenBodyInput = {
    blocked: false,
    chartState: 'ST-02',
    brokenMasked: false,
    summaryKnown: true,
    drawnErrorCount: 2,
    brokenError: false,
    broken: { requestKey: NOW, traces: [{}, {}] },
    viewKey: NOW,
  };

  it.each([
    ['① 401 → 틀만', { blocked: true, brokenMasked: true }, 'frame'],
    ['①′ 차트 자리 오류 → 틀만', { chartState: 'ST-09' as const, brokenError: true }, 'frame'],
    ['③ OK 필터 → 가림', { brokenMasked: true, summaryKnown: false }, 'masked'],
    ['④ 요약 모름 → 뼈대', { summaryKnown: false, drawnErrorCount: null }, 'skeleton'],
    ['⑤ 오류 0 → 빈 문구', { drawnErrorCount: 0, broken: undefined }, 'empty'],
    ['⑥ 칸 조회 오류 → 오류 상자', { brokenError: true }, 'error'],
    ['⑦ 칸 응답 없음 → 뼈대', { broken: undefined }, 'skeleton'],
    ['⑦ 다른 조건의 칸 응답 → 뼈대', { broken: { requestKey: OLD, traces: [{}] } }, 'skeleton'],
    ['⑧ 행 0 → 빈 문구', { broken: { requestKey: NOW, traces: [] } }, 'empty'],
    ['⑧ 행', {}, 'rows'],
  ] as const)('picksTheFirstMatchingBody — %s', (_label, over, kind) => {
    expect(brokenBodyKind({ ...base, ...over })).toBe(kind);
  });
});
