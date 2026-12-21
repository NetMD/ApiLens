// useOverflowTabStop — 넘칠 때만 탭 정지 · 잴 수 없으면 안 넘침 (DD-R35-14 · 정정 DVS-R35-6).
//   happy-dom 은 배치가 0 이라 scrollWidth · clientWidth 를 박고 가짜 ResizeObserver 콜백을 손으로 부른다.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { useOverflowTabStop } from '../hooks/useOverflowTabStop';

function Box(): React.ReactNode {
  const ref = useRef<HTMLDivElement | null>(null);
  const tabStop = useOverflowTabStop(ref, '결과 칸');
  return (
    <div ref={ref} data-testid="box" {...tabStop}>
      <span>내용</span>
    </div>
  );
}

let fire: (() => void) | null = null;
class FakeObserver {
  constructor(cb: () => void) {
    fire = cb;
  }
  observe(): void {}
  disconnect(): void {}
}

function size(el: HTMLElement, scroll: number, client: number): void {
  Object.defineProperty(el, 'scrollHeight', { value: scroll, configurable: true });
  Object.defineProperty(el, 'clientHeight', { value: client, configurable: true });
}

describe('useOverflowTabStop', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    fire = null;
  });

  it('addsNoTabStopWhenSizesCannotBeMeasured', () => {
    render(<Box />);
    const box = screen.getByTestId('box');
    expect(box).not.toHaveAttribute('tabindex');
    expect(box).not.toHaveAttribute('role');
  });

  it('addsNamedRegionTabStopWhenContentOverflows', () => {
    vi.stubGlobal('ResizeObserver', FakeObserver);
    render(<Box />);
    const box = screen.getByTestId('box');
    size(box, 400, 320);
    act(() => fire?.());
    expect(box).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('region', { name: '결과 칸' })).toBe(box);
  });

  it('removesTabStopWhenContentStopsOverflowing', () => {
    vi.stubGlobal('ResizeObserver', FakeObserver);
    render(<Box />);
    const box = screen.getByTestId('box');
    size(box, 400, 320);
    act(() => fire?.());
    size(box, 100, 320);
    act(() => fire?.());
    expect(box).not.toHaveAttribute('tabindex');
  });
});
