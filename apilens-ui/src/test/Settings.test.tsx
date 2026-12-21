// Settings 화면 — h1 · 구역 제목 넷의 문서 차례 · 한 구역 조회 실패가 다른 구역을 막지 않음 (모양 단언 0).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Settings } from '../pages/Settings';
import { ToastProvider } from '../components/Toast';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
const STATUS = { paused: false, pausedAt: null, sqliteBusyEncountered: 0, sqliteBusyDropped: 0, traceSummaryDeferred: 0, dbSizeBytes: 1, freePageBytes: 0, optimizeAdvised: false };

export function mockSettingsApi(maskingFails: boolean): void {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes('/v1/masking-rules')) {
      return Promise.resolve(maskingFails ? json({ error: 'x' }, 500) : json({ rules: [] }));
    }
    if (url.includes('/v1/maintenance/status')) return Promise.resolve(json(STATUS));
    if (url.includes('/v1/settings')) return Promise.resolve(json({ settings: { 'retention.days': 30 }, lastCleanupAt: 0 }));
    return Promise.resolve(json({}));
  });
}

export function renderSettings(): void {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/settings']}>
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <Settings />
        </ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('Settings 화면', () => {
  afterEach(() => vi.restoreAllMocks());

  it('showsH1AndFourSectionHeadingsInDocumentOrder', () => {
    mockSettingsApi(false);
    renderSettings();
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
    const names = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(names).toEqual(['API Key', 'Retention', '데이터 관리', 'Masking rules']);
  });

  it('keepsRetentionInputVisibleWhenOnlyMaskingRulesFail', async () => {
    mockSettingsApi(true);
    renderSettings();
    expect(await screen.findByLabelText('보관 기간 (일)')).toBeInTheDocument();
    expect(await screen.findByText('설정을 불러오지 못했어요.', undefined, { timeout: 4000 })).toBeInTheDocument();
  });
});

describe('Settings — 구역 이동', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('movesFocusToSectionHeadingWhenSectionNavButtonPressed', async () => {
    mockSettingsApi(false);
    renderSettings();
    const nav = screen.getByRole('navigation', { name: '설정 구역' });
    const labels = Array.from(nav.querySelectorAll('button')).map((b) => b.textContent);
    expect(labels).toEqual(['API Key', '보관 기간', '데이터 관리', '마스킹 룰']);
    (nav.querySelectorAll('button')[3] as HTMLButtonElement).click();
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2, name: 'Masking rules' }));
    (nav.querySelectorAll('button')[1] as HTMLButtonElement).click();
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2, name: 'Retention' }));
  });
});
