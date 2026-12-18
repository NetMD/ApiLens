// Live 토글. ON 시 5초마다 refetch. OFF=스냅샷.
// [R34 · 부록 A2.2] 어두운 띠 위 모양 — 켜짐 = 청록 바탕 · 꺼짐 = 투명. 문구 · role · aria 무변.
import type { ReactNode } from 'react';
import { BAND_CONTROL_BASE, BAND_CONTROL_OFF, BAND_FOCUS_RING } from '../lib/bandClasses';

interface Props {
  value: boolean;
  onChange: (next: boolean) => void;
}

export function LiveToggle({ value, onChange }: Props): ReactNode {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      aria-label="Live refresh"
      onClick={() => onChange(!value)}
      className={
        value
          ? `${BAND_CONTROL_BASE} gap-2 border-band-live-line bg-band-live-bg px-3 text-sm font-medium text-band-live-fg ${BAND_FOCUS_RING}`
          : `${BAND_CONTROL_BASE} ${BAND_CONTROL_OFF} gap-2 px-3 text-sm ${BAND_FOCUS_RING}`
      }
    >
      <span
        aria-hidden
        className={
          value
            ? 'inline-block h-2 w-2 rounded-full bg-band-accent'
            : 'inline-block h-2 w-2 rounded-full bg-band-fg-faint'
        }
      />
      Live
    </button>
  );
}
