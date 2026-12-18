// ExceptionBox — 오류 상자 한 부품(그래프 끊긴 역 상자 · 패널 속성 칸이 함께 쓴다 · [R34 · 부록 B2.2 · UX §7]).
//
// 옛 결정 「카드 안 왼쪽 4px 줄 상자」(SelectedSpanCard 안 함수 · F2) → R34 노선도에서 사방 1px 테두리 + 옅은 오류 바탕의
//   독립 부품으로 바뀜(UXD-R34-17 · DD-R34-22). 글자 규칙은 옮기기 전 그대로 — (no message) · (stacktrace not captured) ·
//   타입 줄은 있을 때만([Phase AB / R31] AC-R31-62 · DD-R31-35).
// CLAUDE.md 「UI 디자인 철학」 인용: 「에러 시 stack trace 즉시 표시 — 노드가 빨갛게 멈추고 옆에 에러 박스」.
//   stack trace 는 누르지 않아도 보인다(접기 0).
// [R34 · screen:DVS-R34-12] 꼬리말이 있으면(그래프 상자) role="region" + aria-labelledby = 꼬리말 알약의 useId() id
//   — 끊긴 역이 여럿이라 id 를 역마다 따로. 새 글자 0.
import type { CSSProperties, ReactNode } from 'react';
import { useId } from 'react';

interface Props {
  attrs: Record<string, unknown>;
  /** 끊긴 역 꼬리말(그래프 상자만). 없으면 패널 꼴(자식 수 = 타입 있음 3 · 없음 2). */
  tail?: string;
  className?: string;
  style?: CSSProperties;
  tabIndex?: number;
}

export function ExceptionBox({ attrs, tail, className = '', style, tabIndex }: Props): ReactNode {
  const tailId = useId();
  const type = attrs['exception.type'];
  const message = attrs['exception.message'];
  const stacktrace = attrs['exception.stacktrace'];
  const messageText = typeof message === 'string' ? message : '(no message)';
  const stackText = typeof stacktrace === 'string' ? stacktrace : '(stacktrace not captured)';
  const focusRing = tabIndex !== undefined ? ' focus-visible:outline-3 focus-visible:outline-stone-900' : '';
  return (
    <div
      className={`rounded-md border border-status-error bg-status-error-tint p-3 font-mono text-xs${focusRing} ${className}`.trim()}
      style={style}
      tabIndex={tabIndex}
      {...(tail !== undefined ? { role: 'region', 'aria-labelledby': tailId } : {})}
    >
      {tail !== undefined && (
        <div className="mb-2">
          <span
            id={tailId}
            className="inline-block rounded-full bg-status-error-strong px-2 py-0.5 font-sans text-[11px] font-semibold text-white"
          >
            {tail}
          </span>
        </div>
      )}
      {typeof type === 'string' && type !== '' && (
        <div className="mb-1 font-semibold text-stone-600 break-all">{type}</div>
      )}
      <div className="mb-2 font-bold text-status-error-strong break-all">{messageText}</div>
      <pre className="whitespace-pre-wrap break-all text-stone-600">{stackText}</pre>
    </div>
  );
}
