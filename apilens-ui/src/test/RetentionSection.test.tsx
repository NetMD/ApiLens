// RetentionSection — 제목 · 라벨 연결 · 저장값 · 꺼짐 조건 · 오류 · 요청 본문 · 실패 · 정리 이력 (모양 단언 0).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RetentionSection } from '../components/settings/RetentionSection';
import { ToastProvider } from '../components/Toast';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
const SETTINGS = { settings: { 'retention.days': 30 }, lastCleanupAt: 0 };

function renderSection(): void {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <RetentionSection />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('RetentionSection', () => {
  afterEach(() => vi.restoreAllMocks());

  it('prefillsSavedValueAndEnablesSaveOnlyWhenChanged', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(SETTINGS));
    renderSection();
    expect(screen.getByRole('heading', { level: 2, name: 'Retention' })).toBeInTheDocument();
    const input = await screen.findByLabelText('보관 기간 (일)');
    expect(input).toHaveValue(30);
    expect(screen.getByRole('button', { name: '저장' })).toBeDisabled();
    fireEvent.change(input, { target: { value: '14' } });
    expect(screen.getByRole('button', { name: '저장' })).toBeEnabled();
    expect(screen.getByText('아직 자동 정리가 실행되지 않았어요.')).toBeInTheDocument();
  });

  it('showsRangeErrorAfterBlurWithAriaInvalid', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(SETTINGS));
    renderSection();
    const input = await screen.findByLabelText('보관 기간 (일)');
    fireEvent.change(input, { target: { value: '0' } });
    fireEvent.blur(input);
    expect(screen.getByText('보관 기간은 1~3650 사이의 정수여야 해요.')).toBeInTheDocument();
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });

  it('sendsRetentionBodyAndShowsSavedToast', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockImplementation((_i, init) =>
      Promise.resolve(json(init?.method === 'PUT' ? { ...SETTINGS, settings: { 'retention.days': 14 } } : SETTINGS)),
    );
    renderSection();
    fireEvent.change(await screen.findByLabelText('보관 기간 (일)'), { target: { value: '14' } });
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    expect(await screen.findByText('설정을 저장했어요.')).toBeInTheDocument();
    const put = spy.mock.calls.find(([, init]) => init?.method === 'PUT');
    expect(JSON.parse(String(put?.[1]?.body))).toEqual({ 'retention.days': 14 });
  });

  it('showsLoadFailureWithRetry', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ error: 'x' }, 500));
    renderSection();
    expect(await screen.findByText('설정을 불러오지 못했어요.', undefined, { timeout: 4000 })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument());
  });
});
