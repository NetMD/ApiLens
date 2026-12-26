// 필터 줄 — 거름(상태 · 들어온 요청만)과 찾기 · 보기(검색 · 표시 방식) 컨트롤의 이름 · 차례 · 배선.
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { TraceFilterBar } from '../components/TraceFilterBar';

describe('TraceFilterBar', () => {
  it('rendersTheControlsInTabOrderAndReportsEachChoice', () => {
    const onInboundOnlyChange = vi.fn();
    const onDisplayModeChange = vi.fn();
    const { container } = render(
      <TraceFilterBar
        status={null}
        q="orders"
        inboundOnly={false}
        displayMode="address"
        onStatusChange={vi.fn()}
        onQChange={vi.fn()}
        onInboundOnlyChange={onInboundOnlyChange}
        onDisplayModeChange={onDisplayModeChange}
      />,
    );
    const inbound = screen.getByRole('switch', { name: '들어온 요청만' });
    const search = screen.getByRole('textbox', { name: '이름 또는 주소로 검색' });
    const mode = within(screen.getByRole('group', { name: '표시 방식' }));
    const address = mode.getByRole('button', { name: '주소', pressed: true });
    const name = mode.getByRole('button', { name: '이름', pressed: false });
    expect([...container.querySelectorAll('button, input')].slice(3)).toEqual([
      inbound,
      search,
      screen.getByRole('button', { name: '검색어 지우기' }),
      address,
      name,
    ]);
    expect(search).toHaveAttribute('placeholder', '이름 또는 주소로 검색 — 예: /api/orders/{id}');
    expect(inbound).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(screen.getByText('들어온 요청만')); // 글을 눌러도 바뀐다
    expect(onInboundOnlyChange).toHaveBeenCalledExactlyOnceWith(true);
    fireEvent.click(name);
    expect(onDisplayModeChange).toHaveBeenCalledExactlyOnceWith('name');
  });
});
