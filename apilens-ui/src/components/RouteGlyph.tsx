// [R34 · 부록 A2.3] 노선 그림말 — 띠 이름 앞(brand) · 빈 상자(empty) · 오류 상자(error) 맨 위.
//   그림말이라 읽기 도구에 안 읽힌다(aria-hidden · focusable=false) — 기존 문구 · 알림 동작 무변(INV-R34-19).
//   색은 토큰 클래스만(hex 0 · DD-R34-17). 높이 24px 이하(대시보드 h-80 자리 안에 들어가야 한다 · 부록 A3.1).
import type { ReactNode } from 'react';

interface Props {
  variant: 'brand' | 'empty' | 'error';
  className?: string;
}

export function RouteGlyph({ variant, className }: Props): ReactNode {
  // 노선 선 색 — 띠 안은 밝은 청록 · 밝은 바탕은 옅은 회색 · 오류 상자는 오류 색.
  const lineClass =
    variant === 'brand' ? 'stroke-band-accent' : variant === 'empty' ? 'stroke-stone-300' : 'stroke-status-error';
  const stopClass = variant === 'brand' ? 'fill-band-accent' : variant === 'empty' ? 'fill-stone-300' : 'fill-stone-400';
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="40"
      height="16"
      viewBox="0 0 40 16"
      className={className}
    >
      {variant === 'error' ? (
        <>
          {/* 끊긴 노선 — 가운데가 비어 있다. */}
          <path d="M2 8 H15" strokeWidth="2.5" strokeLinecap="round" className="stroke-stone-400" />
          <path d="M25 8 H38" strokeWidth="2.5" strokeLinecap="round" className={lineClass} />
          <circle cx="2.5" cy="8" r="2.5" className={stopClass} />
          <circle cx="20" cy="8" r="3.5" className="fill-status-error" />
        </>
      ) : (
        <>
          <path d="M3 8 H37" strokeWidth="2.5" strokeLinecap="round" className={lineClass} />
          <circle cx="4" cy="8" r="3" className={stopClass} />
          <circle cx="20" cy="8" r="3" className={stopClass} />
          <circle cx="36" cy="8" r="3" className={variant === 'brand' ? 'fill-band-alert' : stopClass} />
        </>
      )}
    </svg>
  );
}
