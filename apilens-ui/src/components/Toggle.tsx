// [Phase H] U1 Step 3 — row 안 토글 컴포넌트 (LiveToggle 와 분리).
//
// UX (§3.4): row 안 작은 switch + 라벨 + 부연 설명. row 보더 border-t border-stone-200.
// [R35 · DD-R35-13 · AC-R35-02-1] 켜짐 색 = --color-accent(v0.12.0 · 옛 값 stone-900). 스위치 몸은 SwitchControl 한 조각이 그린다.
//   받는 값(label · description · checked · onChange · id)은 그대로다.
import type { ReactNode } from 'react';
import { SwitchControl } from './SwitchControl';

interface Props {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  /** ID — htmlFor 연결용. 미지정 시 자동 생성 안 함, 외부에서 줄 것. */
  id?: string;
}

export function Toggle({ label, description, checked, onChange, id }: Props): ReactNode {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div className="flex-1">
        <label htmlFor={id} className="text-sm font-medium text-stone-900">
          {label}
        </label>
        {description !== undefined && <p className="mt-1 text-xs text-stone-500">{description}</p>}
      </div>
      {id !== undefined ? (
        <SwitchControl id={id} checked={checked} onChange={onChange} aria-label={label} />
      ) : (
        <SwitchControl checked={checked} onChange={onChange} aria-label={label} />
      )}
    </div>
  );
}
