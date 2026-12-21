// [Phase R15] AC-B4-1 — ActiveServices 일시정지 배지 단위 테스트.
//
// 검증 의무 (정방향 동사 명시 — EXT-003 lock-in 회귀 가드. 본 phase 는 사용자 명시 비협상 D01~D08 보유):
//   displaysPausedBadgeWhenPaused — paused=true → "수신 일시정지 중" 배지 노출
//   rendersNoBadgeWhenNotPaused — paused=false → 배지 미노출(동작 정상 단언)
// 반대 방향 lock-in 동사(hides*/rejects*/denies*) 0건.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { ActiveServices } from '../pages/ActiveServices';
import { ToastProvider } from '../components/Toast';
import type { ServiceInfo } from '../types/api';
import { HEALTH_ACTIVE_MAX_MS, HEALTH_STALE_MAX_MS, registeredServicesLabel } from '../lib/constants';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

// status 폴링 + services 목록 fetch mock. behavior 로 paused 분기.
function mockApi(paused: boolean): void {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes('/v1/maintenance/status')) {
      return Promise.resolve(jsonResponse({ paused, pausedAt: paused ? 1_730_000_000_000 : null, sqliteBusyEncountered: 0, sqliteBusyDropped: 0, traceSummaryDeferred: 0, dbSizeBytes: 1_442_205_696, freePageBytes: 179_621_888, optimizeAdvised: false }));
    }
    if (url.includes('/v1/services')) {
      return Promise.resolve(jsonResponse({ services: [] }));
    }
    if (url.includes('/v1/setup/state')) {
      return Promise.resolve(jsonResponse({ completed: true, completedAt: 1, serverUrl: 'x' }));
    }
    return Promise.resolve(jsonResponse({ error: 'unexpected' }, 500));
  });
}

function renderPage(): void {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MemoryRouter initialEntries={['/services']}>
          <ActiveServices />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('ActiveServices — 수신 일시정지 배지', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('displaysPausedBadgeWhenPaused — paused=true 시 "수신 일시정지 중" 배지 노출', async () => {
    mockApi(true);
    renderPage();
    expect(await screen.findByText('수신 일시정지 중')).toBeInTheDocument();
  });

  it('rendersNoBadgeWhenNotPaused — paused=false 시 배지 미노출', async () => {
    mockApi(false);
    renderPage();
    // h1 "Services" 는 떠도 배지는 없어야 함.
    expect(await screen.findByRole('heading', { name: 'Services' })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText('수신 일시정지 중')).toBe(null);
    });
  });
});

// ────────────────────────────────────────────────────────────────────────────
// [R35 · TE-6 · AC-R35-04-1 · 2 · 3 · 7 · AC-R35-03-4] 개수 넷 · 「등록된 서비스 N개」 · 상태 기준 글 · 상태 이름.
//   상태 기준 = 열림 — DQ-R35-2 기본값 (가)(숫자는 lib/constants 두 상수에서 만든다).

function svc(name: string, healthStatus: ServiceInfo['healthStatus']): ServiceInfo {
  return { name, registeredAt: 1, lastSeenAt: healthStatus === 'never' ? null : 2, source: 'auto', traceCount: 1, healthStatus, agentVersion: null };
}

function mockServices(services: ServiceInfo[], paused = false): void {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes('/v1/maintenance/status')) {
      return Promise.resolve(jsonResponse({ paused, pausedAt: paused ? 1 : null, sqliteBusyEncountered: 0, sqliteBusyDropped: 0, traceSummaryDeferred: 0, dbSizeBytes: 1, freePageBytes: 0, optimizeAdvised: false }));
    }
    if (url.includes('/v1/services')) return Promise.resolve(jsonResponse({ services }));
    return Promise.resolve(jsonResponse({ error: 'unexpected' }, 500));
  });
}

function countValues(): number[] {
  const list = screen.getByRole('list', { name: '상태별 서비스 수' });
  return [...list.querySelectorAll('li .font-mono')].map((el) => Number(el.textContent));
}

describe('ActiveServices — 개수 넷 · 등록 줄 · 상태 기준', () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it('sumsFourCountsToRowCount — 서비스 셋 · 상태 둘 → 네 수 합 = 행 수 (AC-R35-04-1)', async () => {
    mockServices([svc('a', 'active'), svc('b', 'active'), svc('c', 'stale')]);
    renderPage();
    await screen.findByText('c');
    expect(countValues()).toEqual([2, 1, 0, 0]);
    expect(countValues().reduce((x, y) => x + y, 0)).toBe(document.querySelectorAll('tbody tr').length);
  });

  it('showsRegisteredServicesLine — 「등록된 서비스 N개」 (AC-R35-04-2)', async () => {
    mockServices([svc('a', 'active'), svc('b', 'never'), svc('c', 'stale')]);
    renderPage();
    expect(await screen.findByText(registeredServicesLabel(3))).toBeInTheDocument();
    expect(registeredServicesLabel(3)).toContain('3');
  });

  it('showsZeroCountsWithEmptyStateForNoServices — 0개 → 개수 넷 0 + 빈 상태 글 (AC-R35-04-7)', async () => {
    mockServices([]);
    renderPage();
    expect(await screen.findByText('아직 등록된 service 가 없어요')).toBeInTheDocument();
    expect(countValues()).toEqual([0, 0, 0, 0]);
  });

  it('buildsHealthLegendFromTwoConstants — 상태 기준 글의 분이 두 상수에서 나온다 (AC-R35-04-3)', async () => {
    mockServices([svc('a', 'active')]);
    renderPage();
    await screen.findByText('a');
    const a = Math.round(HEALTH_ACTIVE_MAX_MS / 60_000);
    const s = Math.round(HEALTH_STALE_MAX_MS / 60_000);
    expect(screen.getByText(`${a}분 안에 trace 가 들어옴`)).toBeInTheDocument();
    expect(screen.getByText(`${a}분 넘게 없음`)).toBeInTheDocument();
    expect(screen.getByText(`${s}분 넘게 없음`)).toBeInTheDocument();
  });

  it('labelsFourStatusesAndKeepsPauseBadgeSeparate — 상태 넷 aria-label · 배지는 상태 표지와 다른 요소 (AC-R35-03-4)', async () => {
    mockServices([svc('a', 'active'), svc('b', 'stale'), svc('c', 'inactive'), svc('d', 'never')], true);
    renderPage();
    await screen.findByText('d');
    const rows = [...document.querySelectorAll('tbody tr')];
    const labels = rows.map((r) => r.querySelector('[aria-label]')?.getAttribute('aria-label'));
    expect(labels).toEqual(['정상', '지연', '끊김', '대기']);
    const badge = await screen.findByText('수신 일시정지 중');
    expect(badge.closest('tbody')).toBe(null);
    expect(badge.closest('[aria-label="상태별 서비스 수"]')).toBe(null);
  });
});
