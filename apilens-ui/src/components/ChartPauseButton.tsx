// [v0.8.0] 차트 일시 정지 — 흐르는 차트(Live ON)와 한 칸 넘김(Live OFF)을 함께 멈추는 버튼.
// 사용자 결정(2026-09-27): 이름은 「차트 일시 정지」, 다시 누르면 지금 시각으로 돌아가 그동안 들어온 요청을 모두 보여 준다.
// 「수신 일시정지」(수집기가 데이터 받기를 멈추는 관리 기능)와는 다른 기능이다 — 이 버튼은 화면만 멈춘다.
// [R34 · 부록 A2.2] 어두운 띠 위 모양 — 켜짐 = 밝은 알약 · 꺼짐 = 투명. 문구 · aria-pressed · title 무변.
import type { ReactNode } from 'react';
import { BAND_CONTROL_BASE, BAND_CONTROL_OFF, BAND_CONTROL_ON, BAND_FOCUS_RING } from '../lib/bandClasses';

interface Props {
  value: boolean;
  onChange: (next: boolean) => void;
}

export function ChartPauseButton({ value, onChange }: Props): ReactNode {
  return (
    <button
      type="button"
      aria-pressed={value}
      onClick={() => onChange(!value)}
      title={value ? '다시 누르면 지금 시각으로 돌아가요' : '차트를 지금 모습으로 멈춰요'}
      className={
        value
          ? `${BAND_CONTROL_BASE} ${BAND_CONTROL_ON} shrink-0 gap-2 whitespace-nowrap px-3 text-sm font-medium ${BAND_FOCUS_RING}`
          : `${BAND_CONTROL_BASE} ${BAND_CONTROL_OFF} shrink-0 gap-2 whitespace-nowrap px-3 text-sm ${BAND_FOCUS_RING}`
      }
    >
      {/* 두 막대 = 일시 정지 표시(눌린 동안은 재생 삼각형) */}
      <svg aria-hidden width="10" height="10" viewBox="0 0 10 10" className="shrink-0">
        {value ? (
          <path d="M2 1 L9 5 L2 9 Z" fill="currentColor" />
        ) : (
          <>
            <rect x="1.5" y="1" width="2.5" height="8" fill="currentColor" />
            <rect x="6" y="1" width="2.5" height="8" fill="currentColor" />
          </>
        )}
      </svg>
      차트 일시 정지
    </button>
  );
}
