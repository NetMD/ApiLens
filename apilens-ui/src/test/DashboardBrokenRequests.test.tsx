// 대시보드 끊긴 요청 칸 · 요약 세 칸 — 설계가 배정했는데 안 만들어졌던 시험(백로그 QR-R34-3-1~4 · RP-R34-1) + 늦은 Retry 초점(CX-2).
//
// 모의는 경로 · 검색 조건으로 정확히 가른다(DashboardPausePolling.test.tsx 꼴). 끊긴 요청 칸 조회 = `/v1/traces?status=ERROR&limit=4`.
//   대표 점 응답의 errorCount 가 칸 조회 문지기 입력이다(Dashboard.tsx `gateCount`). 칸 응답은 차례 큐로 넣는다 —
//   'ok' 행 수 · 'fail'(500) · 'hold'(시험이 손으로 푸는 응답 = 늦은 응답을 결정적으로 만든다).
// 정방향 동사만(EXT-003) — 반대 방향 동사 0.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { Dashboard } from '../pages/Dashboard';
import { setDisplayMode } from '../lib/displayMode';
import type { TracePoint, TraceSummary } from '../types/api';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

type BrokenStep = { kind: 'ok'; rows: number } | { kind: 'fail' } | { kind: 'hold' };

interface Api {
  brokenCalls: number;
  /** 칸 조회마다 실린 종류 인자(없으면 null). */
  brokenKinds: Array<string | null>;
  /** 대표 점 응답 — 다음 조회부터 이 값. */
  points: { totalCount: number; errorCount: number; points: TracePoint[] };
  services: Array<{ name: string }>;
  /** 칸 응답 차례(앞에서 하나씩 꺼냄 · 비면 마지막 'ok' 꼴로 errorCount 행). */
  brokenQueue: BrokenStep[];
  /** 'hold' 로 붙잡은 응답을 행 n 으로 푼다. */
  release: (rows: number) => void;
}

/** 홀수 행만 주소가 있다 — 짝수 행은 칸이 아예 없는 옛 수집기 꼴. */
function row(i: number): TraceSummary {
  return {
    traceId: `t${i}`,
    rootOperation: `com.acme.OrderController#get${i}`,
    ...(i % 2 === 1 ? { rootAddress: `GET /orders/{id}/${i}`, rootKind: 'SERVER' } : {}),
    serviceName: 'svc',
    startTime: Date.now() - 30_000,
    durationMs: 10 + i,
    status: 'ERROR',
    spanCount: 1,
    hasError: true,
  };
}

function rows(n: number): TraceSummary[] {
  return Array.from({ length: n }, (_, i) => row(i));
}

function mockApi(): Api {
  let held: ((rows: number) => void) | null = null;
  const api: Api = {
    brokenCalls: 0,
    brokenKinds: [],
    points: { totalCount: 0, errorCount: 0, points: [] },
    services: [{ name: 'svc' }],
    brokenQueue: [],
    release: (n) => {
      const r = held;
      held = null;
      r?.(n);
    },
  };
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const u = new URL(url, 'http://localhost');
    const path = u.pathname;
    if (path === '/v1/maintenance/status') {
      return Promise.resolve(jsonResponse({ paused: false, pausedAt: null, sqliteBusyEncountered: 0, sqliteBusyDropped: 0, traceSummaryDeferred: 0, dbSizeBytes: 1, freePageBytes: 0, optimizeAdvised: false }));
    }
    if (path === '/v1/trace-points') {
      return Promise.resolve(jsonResponse({ bucketMs: 1_000, slowCount: 0, errorsReduced: false, buckets: [], ...api.points }));
    }
    if (path === '/v1/traces' && u.searchParams.get('status') === 'ERROR' && u.searchParams.get('limit') === '4') {
      api.brokenCalls += 1;
      api.brokenKinds.push(u.searchParams.get('rootKind'));
      const step = api.brokenQueue.shift() ?? { kind: 'ok', rows: Math.min(api.points.errorCount, 4) };
      if (step.kind === 'fail') return Promise.resolve(jsonResponse({ error: 'boom' }, 500));
      if (step.kind === 'hold') {
        return new Promise<Response>((resolve) => {
          held = (n) => resolve(jsonResponse({ traces: rows(n), nextCursor: null }));
        });
      }
      return Promise.resolve(jsonResponse({ traces: rows(step.rows), nextCursor: null }));
    }
    if (path === '/v1/traces') return Promise.resolve(jsonResponse({ traces: [], nextCursor: null }));
    if (path === '/v1/services') return Promise.resolve(jsonResponse({ services: api.services }));
    return Promise.resolve(jsonResponse({ error: 'unexpected' }, 500));
  });
  return api;
}

function renderDashboard(search = 'service=svc&live=true'): ReturnType<typeof render> {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/?${search}`]}>
        <Dashboard />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const slot = (): HTMLElement => screen.getByTestId('broken-slot');

/** 칸을 「실패 상자」까지 데려간다 — 첫 조회 + RQ 재시도 1회(약 1초) 둘 다 실패. */
async function reachBrokenError(api: Api): Promise<void> {
  api.brokenQueue.push({ kind: 'fail' }, { kind: 'fail' });
  renderDashboard();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1_500);
  });
  await waitFor(() => expect(within(slot()).getByRole('button')).toBeInTheDocument());
}

describe('Dashboard — 끊긴 요청 칸 · 요약 세 칸', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    setDisplayMode('address');
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  // RP-R34-1 · AC-R34-02-3 — 세 칸 값은 건수 칸이지 그린 점 수가 아니다(점 2 < 건수 8).
  it('showsTheCountFieldNotTheDrawnPointCountInTheSummary — 점 2개 · 건수 8 → 첫 칸 8', async () => {
    const api = mockApi();
    const now = Date.now();
    api.points = {
      totalCount: 8,
      errorCount: 0,
      points: [
        { traceId: 'p1', rootOperation: 'GET /a', startTime: now - 60_000, durationMs: 12, status: 'OK', hasError: false },
        { traceId: 'p2', rootOperation: 'GET /b', startTime: now - 30_000, durationMs: 15, status: 'OK', hasError: false },
      ],
    };
    renderDashboard();
    await screen.findByText('지금 끊긴 요청이 없어요');
    expect(screen.getByText('수집된 trace').nextElementSibling?.textContent).toBe('8');
  });

  // QR-R34-3-3 · AC-R34-02-17 — 서비스 0 · 서비스 미선택이면 칸 · 요약을 그리지 않고 칸 조회 0번.
  it('sendsNoBrokenRequestQueryWithoutAService — 서비스 0 · 미선택 둘 다 칸 조회 0', async () => {
    const api = mockApi();
    api.points = { totalCount: 5, errorCount: 3, points: [] };
    api.services = [];
    const first = renderDashboard('live=true'); // AC 시험 방법 = 서비스 없이 연다(주소에 service 없음)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6_000);
    });
    expect(screen.queryByTestId('broken-slot')).toBeNull();
    first.unmount();

    api.services = [{ name: 'svc' }, { name: 'svc2' }]; // 둘 이상이면 자동 선택 0 → 미선택 갈래
    renderDashboard('live=true');
    await screen.findByText('상단에서 서비스를 선택하세요.');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6_000);
    });
    expect(screen.queryByTestId('broken-slot')).toBeNull();
    expect(api.brokenCalls).toBe(0);
  });

  // AC-R36-06-9 · RPB-R35-25 — 옛 주소(service=)로 들어왔는데 서비스가 0개면 칸 조회 0.
  it('sendsNoBrokenRequestQueryForAnOldServiceLinkWhenNoServiceExists', async () => {
    const api = mockApi();
    api.points = { totalCount: 5, errorCount: 3, points: [] };
    api.services = [];
    renderDashboard('service=gone&live=true');
    await screen.findByText('No services yet');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6_000);
    });
    expect(api.brokenCalls).toBe(0);
  });

  // AC-R36-06-4 — 「들어온 요청만」을 켜면 칸 조회에도 종류 인자가 실린다.
  it('sendsTheInboundFilterOnTheBrokenRequestQuery', async () => {
    const api = mockApi();
    api.points = { totalCount: 5, errorCount: 2, points: [] };
    renderDashboard('service=svc');
    await waitFor(() => expect(api.brokenKinds).toEqual([null]));
    fireEvent.click(screen.getByRole('switch', { name: '들어온 요청만' }));
    await waitFor(() => expect(api.brokenKinds).toEqual([null, 'SERVER']));
  });

  // QR-R34-3-1 · AC-R34-02-12 — 제목 N 과 행 수가 한 박자 어긋나도 오류 표시 없이 둘 다 그대로 · 다음 응답 뒤 맞음.
  it('keepsBothValuesWhileOneBeatApartAndMatchesAfterTheNextResponse — 제목 3 · 행 1 → 다음 응답 뒤 행 3', async () => {
    const api = mockApi();
    api.points = { totalCount: 10, errorCount: 3, points: [] };
    api.brokenQueue.push({ kind: 'ok', rows: 1 }, { kind: 'ok', rows: 3 });
    renderDashboard();
    await screen.findByText('지금 3건이 끊겼어요');
    await waitFor(() => expect(within(slot()).getAllByRole('listitem')).toHaveLength(1));
    expect(within(slot()).queryByRole('button')).toBeNull(); // 어긋남은 오류가 아니다 — 실패 상자 · Retry 0
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_500); // 다음 대표 점 · 칸 주기(LIVE_POLL_MS)
    });
    await waitFor(() => expect(within(slot()).getAllByRole('listitem')).toHaveLength(3));
    expect(screen.getByText('지금 3건이 끊겼어요')).toBeInTheDocument();
  });

  // AC-R36-03-2 · 3 · 4 · 5 — 주소 있는 행만 표시 방식을 따르고, 주소 없는 행의 글자 · 올림 글은 그대로다.
  it('showsTheAddressInTheSlotRowsAndFollowsTheDisplayMode — 주소 없는 행은 두 방식에서 같은 이름', async () => {
    const api = mockApi();
    api.points = { totalCount: 2, errorCount: 2, points: [] };
    renderDashboard();
    await waitFor(() => expect(within(slot()).getAllByRole('listitem')).toHaveLength(2));
    const labels = (): Array<[string | null, string | null]> =>
      [...slot().querySelectorAll('[title]')].map((e) => [e.textContent, e.getAttribute('title')]);
    const plain = ['OrderController#get0', 'com.acme.OrderController#get0'];
    expect(labels()).toEqual([plain, ['GET /orders/{id}/1', 'GET /orders/{id}/1\ncom.acme.OrderController#get1']]);
    act(() => setDisplayMode('name'));
    expect(labels()).toEqual([plain, ['OrderController#get1', 'com.acme.OrderController#get1\nGET /orders/{id}/1']]);
  });

  // AC-R36-03-13 — 좁은 창(한 열)에서 긴 주소의 온 길이가 격자 열을 늘리지 않게 하는 전제. 실제 폭은 브라우저로 본다.
  it('letsTheSlotColumnShrinkBelowALongAddress — 칸 틀 min-w-0', async () => {
    mockApi();
    renderDashboard();
    expect((await screen.findByTestId('broken-slot')).parentElement).toHaveClass('min-w-0');
  });

  // QR-R34-3-2 · AC-R34-02-14 — 오류 0 이던 창에 첫 오류 → 최대 「대표 점 주기 + 두 응답 시간」 안에 칸에 보인다
  //   (Dashboard.tsx 문지기 주석 · DD-R34-2). 응답 시간 0 인 모의라 상한 = 대표 점 주기 5초 + 여유 0.5초.
  it('showsTheFirstErrorInTheSlotWithinOnePointsCycle — 오류 0 → 1 이 5.5초 안에 칸 행', async () => {
    const api = mockApi();
    api.points = { totalCount: 4, errorCount: 0, points: [] };
    renderDashboard();
    await screen.findByText('이 범위에는 끊긴 요청이 없어요.');
    expect(api.brokenCalls).toBe(0); // 오류 0 이면 문지기가 닫아 칸 조회 0
    api.points = { totalCount: 5, errorCount: 1, points: [] };
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_500);
    });
    expect(within(slot()).getAllByRole('listitem')).toHaveLength(1);
  });

  // QR-R34-3-4 · AC-R34-02-18 칸 — 칸 조회만 실패 → 칸 안에서만 알림 · 다시 시도 가능 · 요약은 그대로.
  //   Retry 응답을 기다리는 동안 대표 점이 오류 0 을 내 문지기가 닫히면 칸은 실패 상자에 머물지 않고 빈 문구로 간다.
  it('clearsTheSlotErrorWhenTheGateClosesWhileRetryIsPending — 실패 상자 → Retry 대기 중 오류 0 → 빈 문구', async () => {
    const api = mockApi();
    api.points = { totalCount: 6, errorCount: 2, points: [] };
    await reachBrokenError(api);
    expect(screen.getByText('지금 2건이 끊겼어요')).toBeInTheDocument(); // 요약 제목은 칸 실패와 무관
    api.brokenQueue.push({ kind: 'hold' });
    fireEvent.click(within(slot()).getByRole('button'));
    api.points = { totalCount: 6, errorCount: 0, points: [] };
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_500);
    });
    await act(async () => {
      api.release(2); // 늦게 온 Retry 응답
      await vi.advanceTimersByTimeAsync(10);
    });
    await waitFor(() => expect(within(slot()).getByText('이 범위에는 끊긴 요청이 없어요.')).toBeInTheDocument());
    expect(within(slot()).queryByRole('button')).toBeNull();
  });

  // CX-2 = BL-R34-RA-3 (PB :247 외부 이월 ④ · 실제 났던 결함) — Retry 를 누르고 응답 전에 칸 밖으로 옮겼으면 늦은 응답이 초점을 빼앗지 않는다.
  it('keepsFocusWhereTheUserMovedItWhenALateRetryResponseArrives — 검색란 초점 유지', async () => {
    const api = mockApi();
    api.points = { totalCount: 6, errorCount: 2, points: [] };
    await reachBrokenError(api);
    api.brokenQueue.push({ kind: 'hold' });
    const retry = within(slot()).getByRole('button');
    retry.focus();
    // happy-dom 은 지워지는 단추의 blur 를 아직 붙어 있을 때 내 카드가 「밖으로 나감」으로 읽는다(결함이 안 보임).
    //   QA 가 재현한 환경(jsdom · 실브라우저)처럼 지워진 단추의 focusout 이 카드에 안 닿게 막아 같은 조건을 만든다.
    retry.addEventListener('focusout', (e) => e.stopPropagation());
    fireEvent.click(retry);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(retry.isConnected).toBe(false); // 결함 조건 — 누른 단추가 뼈대로 바뀌며 지워짐
    const search = screen.getByRole('textbox');
    act(() => search.focus());
    await act(async () => {
      api.release(2);
      await vi.advanceTimersByTimeAsync(10);
    });
    await waitFor(() => expect(within(slot()).getAllByRole('listitem')).toHaveLength(2));
    expect(document.activeElement).toBe(search);
  });

  // 대조 — 옮기지 않았으면 회복 뒤 칸 틀로(FC-R34-6 그대로 · 버림 가드가 정상 흐름을 안 막는다 [S-365]).
  it('focusesTheSlotAfterARecoveredRetryWhenTheUserStayed — 칸 틀로', async () => {
    const api = mockApi();
    api.points = { totalCount: 6, errorCount: 2, points: [] };
    await reachBrokenError(api);
    api.brokenQueue.push({ kind: 'hold' });
    const retry = within(slot()).getByRole('button');
    retry.focus();
    retry.addEventListener('focusout', (e) => e.stopPropagation()); // 위 it 와 같은 조건(지워진 단추 blur 가 카드에 안 닿음)
    fireEvent.click(retry);
    await act(async () => {
      api.release(2);
      await vi.advanceTimersByTimeAsync(10);
    });
    await waitFor(() => expect(document.activeElement).toBe(slot()));
  });
});
