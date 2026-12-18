// [R34 · 부록 A1.6] trace 상태 칩 — 목록(TraceList)과 끊긴 요청 칸(BrokenRequestsCard)이 같은 칩을 쓴다.
//   TraceList.tsx 의 CHIP_CLASS · CHIP_LABEL 을 옮겼다(컴포넌트 파일에서 상수를 내보내면 react-refresh 경고).
import type { StatusColorKey } from './colors';

export const STATUS_CHIP_CLASS: Record<StatusColorKey, string> = {
  ok:    'bg-stone-100 text-stone-500',
  slow:  'bg-[color:var(--color-status-slow)]/10 text-[color:var(--color-status-slow)]',
  error: 'bg-[color:var(--color-status-error)]/10 text-[color:var(--color-status-error)]',
};

export const STATUS_CHIP_LABEL: Record<StatusColorKey, string> = {
  ok:    'OK',
  slow:  'SLOW',
  error: 'ERR',
};
