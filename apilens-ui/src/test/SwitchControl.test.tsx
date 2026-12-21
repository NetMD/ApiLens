// SwitchControl — 역할 · aria-checked · 잠김(aria-disabled + 누름 무시 · 초점 유지) (UXD-R35-07 · 정정 DVS-R35-3).
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SwitchControl } from '../components/SwitchControl';

describe('SwitchControl', () => {
  it('exposesSwitchRoleAndCheckedState', () => {
    render(<SwitchControl checked aria-label="룰 활성화" onChange={() => undefined} />);
    expect(screen.getByRole('switch', { name: '룰 활성화' })).toHaveAttribute('aria-checked', 'true');
  });

  it('callsOnChangeWithNextValue', () => {
    const onChange = vi.fn();
    render(<SwitchControl checked={false} aria-label="s" onChange={onChange} />);
    fireEvent.click(screen.getByRole('switch', { name: 's' }));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('keepsFocusAndIgnoresPressWhileLocked', () => {
    const onChange = vi.fn();
    render(<SwitchControl checked aria-label="s" disabled onChange={onChange} />);
    const sw = screen.getByRole('switch', { name: 's' });
    sw.focus();
    fireEvent.click(sw);
    expect(onChange).not.toHaveBeenCalled();
    expect(sw).toHaveAttribute('aria-disabled', 'true');
    expect(sw).not.toHaveAttribute('disabled');
    expect(sw).toHaveFocus();
  });
});
