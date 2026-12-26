// [R34 · 설계 §5.2 · 부록 A4.4 · 정정 screen:DVS-R34-2 · 16 · UXD-R34-10 · 11] 끊긴 요청 칸 — 차트 옆 고정 틀.
//   틀(요소 · 높이 · 머리)은 갈래와 무관하게 같다 — 0건 · n건 · 가림 · 실패가 모두 같은 높이(UXD-R34-11).
//   몸 갈래는 부르는 쪽이 `brokenBodyKind()`(lib/dashboardSummary)로 정해 넘긴다 — 이 조각은 판정하지 않는다.
//   오류 몸 = 공통 `ErrorState` 그대로(받는 값 늘리지 않음 · 정정 screen:DVS-R34-2). Retry 뒤 초점은 부르는 쪽이
//   `slotRef` 안 첫 단추(없으면 틀)로 옮긴다(FC-R34-6 · 7).
//   행 링크 = 목록 행과 같은 식(`TraceList` 의 `/traces/{id}` + searchAcrossRoutes · HV-R34-2 · 새 식 0).
import type { ReactNode, RefObject } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { TraceSummary } from '../types/api';
import type { BrokenBodyKind } from '../lib/dashboardSummary';
import { BROKEN_ROWS_MAX } from '../lib/dashboardSummary';
import { searchAcrossRoutes } from '../lib/routeSearch';
import { statusColorKey } from '../lib/colors';
import { STATUS_CHIP_CLASS, STATUS_CHIP_LABEL } from '../lib/statusChip';
import { formatHms } from '../lib/time';
import { rowLabel, useDisplayMode } from '../lib/displayMode';
import { ErrorState } from './ErrorState';

interface Props {
  kind: BrokenBodyKind;
  /** 그릴 행(최대 BROKEN_ROWS_MAX) — `rows` 갈래에서만 쓴다. */
  rows: ReadonlyArray<TraceSummary>;
  /** 칸 조회 오류 — `error` 갈래에서 `ErrorState` 에 그대로. */
  error: unknown;
  onRetry: () => void;
  slotRef: RefObject<HTMLElement | null>;
  /** 초점이 틀 안에 들어옴 · 나감(지워진 요소의 blur 는 무시 — 목록 자리 꼴). */
  onFocusInside: (inside: boolean) => void;
}

/** 몸 가운데 글 한 줄(가림 · 빈 문구) — 같은 꼴. */
function CenterText({ children }: { children: ReactNode }): ReactNode {
  return <p className="grid flex-1 place-items-center px-4 text-center text-[13px] text-stone-500">{children}</p>;
}

export function BrokenRequestsCard({ kind, rows, error, onRetry, slotRef, onFocusInside }: Props): ReactNode {
  const [searchParams] = useSearchParams();
  const search = searchAcrossRoutes(searchParams);
  const [displayMode] = useDisplayMode();
  const shown = rows.slice(0, BROKEN_ROWS_MAX);
  const hasRows = kind === 'rows' && shown.length > 0;

  const body = ((): ReactNode => {
    switch (kind) {
      case 'frame':
        return null; // 401 · 차트 자리 오류 — 틀과 머리만
      case 'masked':
        return <CenterText>상태 필터가 OK 라서 끊긴 요청을 숨겼어요.</CenterText>; // UC-R34-13
      case 'empty':
        return <CenterText>이 범위에는 끊긴 요청이 없어요.</CenterText>; // UC-R34-12
      case 'skeleton':
        // 글자 없는 행 꼴 뼈대 4줄(UC-R34-15) · 읽기 이름은 LoadingSkeleton 꼴 승계(정정 screen:DVS-R34-16).
        return (
          <div role="status" aria-label="Loading" className="space-y-2 px-4 py-2">
            {Array.from({ length: BROKEN_ROWS_MAX }, (_, i) => (
              <div key={i} className="h-[57px] animate-pulse rounded bg-stone-100 motion-reduce:animate-none" />
            ))}
          </div>
        );
      case 'error':
        return (
          <div className="flex flex-1 flex-col justify-center px-2">
            <ErrorState error={error} onRetry={onRetry} />
          </div>
        );
      case 'rows':
        if (shown.length === 0) return <CenterText>이 범위에는 끊긴 요청이 없어요.</CenterText>;
        return (
          <ul className="divide-y divide-stone-200">
            {shown.map((t) => {
              const key = statusColorKey(t);
              const label = rowLabel(t, displayMode, 'row');
              return (
                <li key={t.traceId}>
                  <Link
                    to={{ pathname: `/traces/${t.traceId}`, search }}
                    className="block px-4 py-2.5 hover:bg-stone-50 focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-stone-900"
                  >
                    <span className="flex items-center gap-2 text-xs tabular-nums text-stone-500">
                      <span
                        className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium ${STATUS_CHIP_CLASS[key]}`}
                      >
                        {STATUS_CHIP_LABEL[key]}
                      </span>
                      <span>{formatHms(t.startTime)}</span>
                      <span>{t.durationMs}ms</span>
                    </span>
                    <span className="block truncate font-mono text-sm font-semibold text-stone-900" title={label.title}>
                      {label.text}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        );
    }
  })();

  return (
    <section
      ref={slotRef}
      aria-labelledby="broken-title"
      data-testid="broken-slot"
      tabIndex={-1}
      className={`flex h-[342px] flex-col overflow-hidden rounded-[10px] border border-t-4 border-stone-200 bg-white ${
        hasRows ? 'border-t-status-error' : 'border-t-stone-300'
      }`}
      onFocus={() => onFocusInside(true)}
      onBlur={(e) => {
        const next = e.relatedTarget;
        if (next instanceof Node && e.currentTarget.contains(next)) return;
        // 초점을 가진 요소가 지워지며 나는 blur 는 「안에 있었다」를 지우지 않는다(목록 자리 꼴 · LF-R34-4).
        if (e.target instanceof Node && !e.target.isConnected) return;
        onFocusInside(false);
      }}
    >
      {/* 카드 머리에 <header> 를 쓰지 않는다 — 띠의 role=banner 와 겹친다(부록 A4.4). */}
      <div className="flex items-center justify-between px-4 pb-2 pt-3">
        <h2 id="broken-title" className="text-[15px] font-bold text-stone-900">
          끊긴 요청
        </h2>
        {hasRows && <span className="text-xs tabular-nums text-stone-500">최근 {shown.length}건</span>}
      </div>
      {body}
    </section>
  );
}
