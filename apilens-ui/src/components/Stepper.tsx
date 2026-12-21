// [Phase H] U1 — Setup wizard 4단계 stepper UI.
//
// [R35 · UXD-R35-15 · 16 · CM-R35-02] 노선 4칸(v0.12.0 · 옛 꼴 = 활성 점 bg-stone-900 · 미진입 bg-stone-200 · 연결선 h-px).
//   지난 역 = --color-accent 채움 + 뒤 선 실선 / 지금 역 = --color-accent 테 + 라벨 굵게 / 남은 역 = stone-400 테 + 앞 선 점선.
//   역 · 선은 그림(aria-hidden)이고 뜻은 「Step n · {라벨}」 글자와 aria-current 가 진다. 역은 눌리지 않는다.
import type { ReactNode } from 'react';

interface Props {
  /** 현재 step (1-based). */
  current: number;
  /** 단계 라벨 (예: ["Server URL", "Service Name", "Capture Options", "JVM 옵션"]). */
  steps: ReadonlyArray<string>;
}

export function Stepper({ current, steps }: Props): ReactNode {
  return (
    <ol
      className="mx-auto grid w-full max-w-2xl"
      style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
      aria-label="Setup steps"
    >
      {steps.map((label, idx) => {
        const stepNum = idx + 1;
        const isActive = stepNum === current;
        const isDone = stepNum < current;
        const isLast = stepNum === steps.length;
        const stationClass = isDone
          ? 'border-accent bg-accent'
          : isActive
            ? 'border-accent bg-white'
            : 'border-stone-400 bg-white';
        // 뒤 선: 다음 역이 지났거나 지금이면 실선, 남은 역이면 점선.
        const lineClass = stepNum < current ? 'border-accent border-solid' : 'border-stone-400 border-dashed';
        const labelClass = isActive
          ? 'mt-2 px-1 text-center text-xs font-semibold text-stone-900'
          : 'mt-2 px-1 text-center text-xs text-stone-500';
        return (
          <li
            key={label}
            className="relative flex flex-col items-center"
            aria-current={isActive ? 'step' : undefined}
          >
            {!isLast && (
              <span
                aria-hidden
                className={`absolute left-1/2 top-2 w-full border-t-4 ${lineClass}`}
              />
            )}
            <span aria-hidden className={`relative z-10 h-5 w-5 rounded-full border-4 ${stationClass}`} />
            <span className={labelClass}>
              Step {stepNum} · {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
