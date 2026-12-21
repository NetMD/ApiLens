// [R35 · DD-R35-13 · UXD-R35-07 · AC-R35-02-1] 스위치 몸 한 조각 — Toggle · MaskingRuleRow 가 같은 몸을 쓴다.
//   누름 넓이 52 × 44 · 트랙 52 × 28(모서리 14 · 안 여백 3) · 손잡이 22. 켜짐 = --color-accent · 꺼짐 = stone-400.
//   잠김(disabled) = 진짜 disabled 속성이 아니라 aria-disabled + 누름 무시다(정정 DVS-R35-3) —
//   잠긴 동안에도 초점이 그 스위치에 남아 저장이 끝난 뒤 body 로 떨어지지 않는다(UF-R35-06).
import type { ReactNode } from 'react';
import { LIGHT_FOCUS_RING } from '../lib/constants';

interface Props {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  id?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
}

export function SwitchControl({
  checked,
  onChange,
  disabled = false,
  id,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
}: Props): ReactNode {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-disabled={disabled || undefined}
      onClick={() => {
        if (!disabled) onChange(!checked);
      }}
      className={`inline-flex h-11 w-[52px] shrink-0 items-center rounded-[14px] ${LIGHT_FOCUS_RING} ${
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
      }`}
    >
      <span
        aria-hidden
        className={`flex h-7 w-[52px] items-center rounded-[14px] p-[3px] ${checked ? 'bg-accent' : 'bg-stone-400'}`}
      >
        <span
          className={`h-[22px] w-[22px] rounded-full bg-white shadow transition-transform duration-150 ease-out motion-reduce:transition-none ${
            checked ? 'translate-x-6' : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  );
}
