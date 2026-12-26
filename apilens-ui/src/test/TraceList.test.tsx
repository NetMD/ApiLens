// 목록 카드 — 줄 글자(주소 / 이름) · 발치(더 보기 · 끝 글).
import { afterEach, describe, expect, it, vi } from 'vitest';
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
        <TraceList
          traces={[trace('a', { rootAddress: 'GET /orders/{id}' }), trace('b', { rootAddress: null }), trace('c')]}
          footer="none"
          onShowMore={vi.fn()}
        />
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

  // AC-R36-05-6 — 발치는 한 번에 하나. 끝 글의 수 = 그린 줄 수(받은 줄을 다 그린 때만 보인다).
  it.each([
    ['none', null],
    ['endNone', '조건에 맞는 요청을 모두 보여 드렸어요.'],
    ['endMore', '최근 2건까지 보여 드려요. 더 앞의 요청은 검색어나 범위로 좁혀 주세요.'],
  ] as const)('showsOneFooterAtATime — %s', (footer, text) => {
    render(
      <MemoryRouter>
        <TraceList traces={[trace('a'), trace('b')]} footer={footer} onShowMore={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByRole('list').nextElementSibling?.textContent ?? null).toBe(text);
  });
});
