// Toggle — 받는 값 · 역할 · 이름 · 누를 때 부르는 것 (모양 단언 0 · 옛 모양에서도 초록이어야 한다).
//   Space · Enter 는 native button 의 브라우저 동작이라 happy-dom 에서 재지 않는다 — 누름(click) 한 갈래로 잰다.
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Toggle } from '../components/Toggle';

describe('Toggle', () => {
  it('exposesSwitchRoleWithCheckedStateAndLabelName', () => {
    render(<Toggle id="t1" label="JDBC 파라미터 캡처" checked onChange={() => undefined} />);
    const sw = screen.getByRole('switch', { name: 'JDBC 파라미터 캡처' });
    expect(sw).toHaveAttribute('aria-checked', 'true');
  });

  it('callsOnChangeWithNegatedValueOncePerPress', () => {
    const onChange = vi.fn();
    render(<Toggle id="t2" label="ResultSet 캡처" checked={false} onChange={onChange} />);
    fireEvent.click(screen.getByRole('switch', { name: 'ResultSet 캡처' }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('linksVisibleLabelToSwitchById', () => {
    render(<Toggle id="t3" label="캡처" checked={false} onChange={() => undefined} />);
    expect(screen.getByText('캡처').closest('label')).toHaveAttribute('for', 't3');
    expect(screen.getByRole('switch', { name: '캡처' })).toHaveAttribute('id', 't3');
  });

  it('showsDescriptionOnlyWhenGiven', () => {
    const { rerender } = render(<Toggle id="t4" label="A" checked onChange={() => undefined} />);
    expect(screen.queryByText('설명 글')).toBeNull();
    rerender(<Toggle id="t4" label="A" description="설명 글" checked onChange={() => undefined} />);
    expect(screen.getByText('설명 글')).toBeInTheDocument();
  });
});
