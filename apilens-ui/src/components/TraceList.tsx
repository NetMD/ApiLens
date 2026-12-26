// 최근 trace 리스트 — 시간 역순 최대 10개.
// status별 시맨틱 칩 (OK/ERR + slow). stone 팔레트로 본문 회색 통일.
// [R28/UXD-25 · UC-R28-11 · AC-28-02-13] 머리 = `최근 {k}건`(k = 그린 행 ≤ 10). 옛 `{k} / {응답 길이}` 의 뒤 숫자가
//   범례 「전체 N건」(창 전체)과 같은 「건」으로 읽혀 지웠다 — 「전체」 ↔ 「최근」 낱말로 가른다.
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { TraceSummary } from '../types/api';
import { searchAcrossRoutes } from '../lib/routeSearch';
import { statusColorKey } from '../lib/colors';
import { STATUS_CHIP_CLASS, STATUS_CHIP_LABEL } from '../lib/statusChip';
import { formatHms } from '../lib/time';
import { rowLabel, useDisplayMode } from '../lib/displayMode';

interface Props {
  traces: ReadonlyArray<TraceSummary>;
}

// [R34 · 부록 A1.6] 칩 상수는 lib/statusChip.ts 로 옮겼다 — 끊긴 요청 칸 행이 같은 칩을 쓴다.

export function TraceList({ traces }: Props): ReactNode {
  const recent = traces.slice(0, 10);
  // 현재 dashboard 필터(service/live/range)를 trace 상세 URL에도 보존 →
  // 뒤로가기 시 history stack에 search가 살아 있어 자동 복원됨.
  const [searchParams] = useSearchParams();
  const search = searchAcrossRoutes(searchParams);
  const [displayMode] = useDisplayMode();

  return (
    <div className="rounded-lg border border-stone-200 bg-white">
      <div className="flex items-center justify-between border-b border-stone-200 px-4 py-2">
        <h2 className="text-sm font-medium text-stone-900">Recent traces</h2>
        <span className="text-xs tabular-nums text-stone-500">최근 {recent.length}건</span>
      </div>
      <ul className="divide-y divide-stone-200">
        {recent.map((t) => {
          const key = statusColorKey(t);
          const label = rowLabel(t, displayMode, 'row');
          return (
            <li key={t.traceId}>
              <Link
                to={{ pathname: `/traces/${t.traceId}`, search }}
                className="flex items-center gap-3 px-4 py-3 hover:bg-stone-50 focus:bg-stone-50 focus:outline-none"
              >
                <span
                  className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium ${STATUS_CHIP_CLASS[key]}`}
                >
                  {STATUS_CHIP_LABEL[key]}
                </span>
                <span
                  className="flex-1 truncate text-sm text-stone-900"
                  title={label.title}
                >
                  {label.text}
                </span>
                <span className="w-16 text-right text-xs tabular-nums text-stone-500">
                  {t.durationMs}ms
                </span>
                <span className="w-20 text-right text-xs tabular-nums text-stone-500">
                  {formatHms(t.startTime)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
