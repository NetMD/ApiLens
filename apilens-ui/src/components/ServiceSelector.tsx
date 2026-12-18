// 서비스 셀렉터 — GET /v1/services 데이터.
// 헤더에서 silent 처리 (에러는 본문 ErrorState에서 알림).
// [R34 · 부록 A2.2] 어두운 띠 위 모양 — 높이 44px · 띠 토큰 · 초점 고리. 문구 · aria 무변.
import type { ChangeEvent, ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { listServices } from '../api/traces';
import { BAND_FOCUS_RING } from '../lib/bandClasses';

interface Props {
  value: string | null;
  onChange: (next: string | null) => void;
}

export function ServiceSelector({ value, onChange }: Props): ReactNode {
  const { data, isLoading } = useQuery({
    queryKey: ['services'],
    queryFn: ({ signal }) => listServices(signal),
    staleTime: 30_000,
    retry: 1,
  });

  const services = data?.services ?? [];

  const handleChange = (e: ChangeEvent<HTMLSelectElement>): void => {
    const next = e.target.value;
    onChange(next === '' ? null : next);
  };

  return (
    <label className="inline-flex items-center gap-2 text-sm text-band-fg-muted">
      <span>Service</span>
      <select
        aria-label="Service"
        value={value ?? ''}
        onChange={handleChange}
        disabled={isLoading}
        className={`h-11 rounded-md border border-band-line bg-band-raised px-2 text-sm text-band-fg disabled:opacity-60 ${BAND_FOCUS_RING}`}
      >
        <option value="">— select —</option>
        {services.map((s) => (
          <option key={s.name} value={s.name}>
            {s.name} ({s.traceCount})
          </option>
        ))}
      </select>
    </label>
  );
}
