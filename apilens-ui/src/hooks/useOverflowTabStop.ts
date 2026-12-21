// [R35 · DD-R35-14 · UXD-R35 SB 다섯 · 곁들임 :238] 넘칠 때만 탭 정지 — 굴릴 것이 있을 때만 상자에 초점을 둔다.
//   굴릴 것이 없는데 탭이 멈추면 키보드 사용자는 빈 정지를 한 번 더 지나야 한다.
//   잴 수 없는 환경(ResizeObserver 없음 · 배치 0 인 시험 환경)에서는 「안 넘침」으로 둔다(정정 DVS-R35-6).
//   같은 관찰자가 상자와 안쪽 첫 자식을 함께 본다 — 내용이 자라 상자 크기는 그대로일 때도 잡는다(정정 DVS-R35-18).
import { useEffect, useState } from 'react';
import type { RefObject } from 'react';

export interface OverflowTabStopProps {
  tabIndex?: number;
  role?: 'region';
  'aria-label'?: string;
}

function overflows(el: HTMLElement): boolean {
  return el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight;
}

/** 시그니처 = `useOverflowTabStop(ref, label) → { tabIndex?, role?, 'aria-label'? }`(정정 DVS-R35-19). */
export function useOverflowTabStop(
  ref: RefObject<HTMLElement | null>,
  label: string,
): OverflowTabStopProps {
  const [over, setOver] = useState(false);

  // 내용이 바뀐 렌더마다 한 번 잰다(값이 같으면 상태를 안 바꿔 다시 그리지 않는다).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const next = overflows(el);
    setOver((prev) => (prev === next ? prev : next));
  });

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      const next = overflows(el);
      setOver((prev) => (prev === next ? prev : next));
    });
    observer.observe(el);
    const child = el.firstElementChild;
    if (child) observer.observe(child);
    return () => observer.disconnect();
  }, [ref]);

  return over ? { tabIndex: 0, role: 'region', 'aria-label': label } : {};
}
