// [R35 · UXD-R35-09 · AC-R35-03-4 · 5] 서비스 상태 그림말 — 짧은 선 + 역 + 굵은 한글 이름.
//   정상 = 실선 + 채운 역 / 지연 = 실선 + 빈 역 / 끊김 = 점선 + 빈 역 / 대기 = 회색 점선 + 빈 역.
//   색을 꺼도 채움 · 실선 · 점선으로 갈린다. 그림은 aria-hidden 이고 뜻은 이름 글자(row 는 aria-label 도)가 진다.
import type { ReactNode } from 'react';
import type { HealthStatus } from '../types/api';
import { STATUS_LABEL_KO } from '../lib/colors';

interface Props {
  status: HealthStatus;
  variant?: 'row' | 'legend';
}

const STROKE: Record<HealthStatus, string> = {
  active: 'stroke-health-active',
  stale: 'stroke-health-stale',
  inactive: 'stroke-health-inactive',
  never: 'stroke-health-never',
};
const FILL: Record<HealthStatus, string> = {
  active: 'fill-health-active',
  stale: 'fill-white',
  inactive: 'fill-white',
  never: 'fill-white',
};

export function StatusGlyph({ status, variant = 'row' }: Props): ReactNode {
  const label = STATUS_LABEL_KO[status];
  const dashed = status === 'inactive' || status === 'never';
  const graphic = (
    <svg aria-hidden width="38" height="14" viewBox="0 0 38 14" className="shrink-0">
      <line
        x1="0"
        y1="7"
        x2="26"
        y2="7"
        strokeWidth="4"
        strokeDasharray={dashed ? '4 3' : undefined}
        className={STROKE[status]}
      />
      <circle cx="31" cy="7" r="4.5" strokeWidth="3" className={`${STROKE[status]} ${FILL[status]}`} />
    </svg>
  );
  if (variant === 'legend') {
    return (
      <span className="inline-flex items-center gap-1.5">
        {graphic}
        <span className="font-semibold text-stone-900">{label}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5" aria-label={label}>
      {graphic}
      <span className="text-sm font-semibold text-stone-900">{label}</span>
    </span>
  );
}
