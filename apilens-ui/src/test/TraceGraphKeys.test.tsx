// 상세 화면의 역(노드) 고르기 — 진짜 단추 · 누름 → 고름 · 다시 → 풂 · ESC → 풂 (QR-R34-3-5 · AC-R36-08-1).
// ★진짜 Enter 키는 여기서 못 본다 — 시험 환경은 단추의 Enter 를 누름으로 바꾸지 않는다. 실제 브라우저 몫(QA)이다.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import type { SpanDetail } from '../types/api';
import { setDisplayMode } from '../lib/displayMode';
import { TraceDetail } from '../pages/TraceDetail';

const OP = 'com.acme.OrderController#get';
const CHILD_OP = 'com.acme.OrderMapper#find';

function span(spanId: string, parentSpanId: string | null, operationName: string, spanKind: SpanDetail['spanKind']): SpanDetail {
  return { spanId, parentSpanId, serviceName: 'svc', operationName, spanKind, startTime: 0, endTime: 5, status: 'OK', attributes: {} };
}

function renderDetail(): void {
  const body = {
    trace: { traceId: 't1', rootOperation: OP, serviceName: 'svc', startTime: 0, durationMs: 5, status: 'OK', spanCount: 2, hasError: false, rootAddress: 'GET /orders/{id}', rootKind: 'SERVER' },
    spans: [span('s1', null, OP, 'SERVER'), span('s2', 's1', CHILD_OP, 'DB')],
  };
  vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
    Promise.resolve(new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })),
  );
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/traces/t1']}>
        <Routes>
          <Route path="/traces/:traceId" element={<TraceDetail />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('TraceGraph — 역 고르기', () => {
  afterEach(() => {
    setDisplayMode('address');
    vi.restoreAllMocks();
  });

  // 시험 환경은 역의 크기를 못 재 그래프가 역을 visibility: hidden 으로 둔다 — 역할 + 이름 찾기 대신 aria-label 로 찾는다.
  const node = (name: string): HTMLElement => screen.getByLabelText(name, { selector: 'button' });

  it('selectsAStationByItsButtonAndClearsItByPressingAgainOrEscape', async () => {
    renderDetail();
    await screen.findByLabelText(OP, { selector: 'button' });
    const button = node(OP);
    expect(button.tagName).toBe('BUTTON');
    expect(button).toBeEnabled();
    expect(button).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(button);
    expect(node(OP)).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(node(OP));
    expect(node(OP)).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(node(OP));
    fireEvent.keyDown(node(OP), { key: 'Escape' });
    expect(node(OP)).toHaveAttribute('aria-pressed', 'false');
  });

  // AC-R36-03-9 — 머리는 표시 방식을 따르고, 역 이름과 고른 구간 카드의 이름은 두 방식에서 구간 이름 그대로다.
  it('keepsTheStationNamesInBothDisplayModes', async () => {
    renderDetail();
    await screen.findByLabelText(OP, { selector: 'button' });
    fireEvent.click(node(CHILD_OP));
    const names = (): string => document.querySelector('main')!.lastElementChild!.textContent! + node(OP).textContent + node(CHILD_OP).textContent;
    const inAddress = names();
    expect(inAddress).toContain('OrderMapper');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('GET /orders/{id}');
    act(() => setDisplayMode('name'));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('OrderController#get');
    expect(names()).toBe(inAddress);
  });
});
