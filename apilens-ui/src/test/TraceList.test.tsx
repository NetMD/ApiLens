// 목록 카드 — 줄 글자(주소 / 이름).
import { afterEach, describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { TraceList } from '../components/TraceList';
import { setDisplayMode } from '../lib/displayMode';
import type { TraceSummary } from '../types/api';

function trace(id: string, extra: Partial<TraceSummary> = {}): TraceSummary {
  return {
    traceId: id,
    rootOperation: `com.acme.OrderController#${id}`,
    serviceName: 'svc',
    startTime: 0,
    durationMs: 1,
    status: 'OK',
    spanCount: 1,
    hasError: false,
    ...extra,
  };
}

/** 줄마다 [보이는 글자, 올림 글]. */
const labels = (): Array<[string | null, string | null]> =>
  screen.getAllByRole('listitem').map((li) => {
    const e = li.querySelector('[title]')!;
    return [e.textContent, e.getAttribute('title')];
  });

describe('TraceList', () => {
  afterEach(() => setDisplayMode('address'));

  // AC-R36-03-2 · 3 · 4 · 5 — 주소 있는 줄 · null 줄 · 칸 없는 줄(옛 수집기)을 섞는다.
  it('showsTheAddressWhereItExistsAndTheOldNameElsewhere', () => {
    const { container } = render(
      <MemoryRouter>
        <TraceList traces={[trace('a', { rootAddress: 'GET /orders/{id}' }), trace('b', { rootAddress: null }), trace('c')]} />
      </MemoryRouter>,
    );
    const old = [
      ['OrderController#b', 'com.acme.OrderController#b'],
      ['OrderController#c', 'com.acme.OrderController#c'],
    ];
    expect(labels()).toEqual([['GET /orders/{id}', 'GET /orders/{id}\ncom.acme.OrderController#a'], ...old]);
    expect(container.innerHTML).not.toContain('undefined');
    act(() => setDisplayMode('name'));
    expect(labels()).toEqual([['OrderController#a', 'com.acme.OrderController#a\nGET /orders/{id}'], ...old]);
  });
});
