// 최근 trace 리스트 — 시간 역순. 처음 10줄, [R36] 「더 보기」로 받은 묶음(최대 100건) 안에서 20줄씩 늘어난다.
//   몇 줄을 그리고 발치에 무엇을 둘지는 부르는 쪽이 `listWindow`(lib/chartSample)로 정해 넘긴다 — 이 조각은 자르지 않는다.
// status별 시맨틱 칩 (OK/ERR + slow). stone 팔레트로 본문 회색 통일.
// [R28/UXD-25 · UC-R28-11 · AC-28-02-13] 머리 = `최근 {k}건`(k = 그린 행). 옛 `{k} / {응답 길이}` 의 뒤 숫자가
//   범례 「전체 N건」(창 전체)과 같은 「건」으로 읽혀 지웠다 — 「전체」 ↔ 「최근」 낱말로 가른다.
import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { TraceSummary } from '../types/api';
import { searchAcrossRoutes } from '../lib/routeSearch';
import { statusColorKey } from '../lib/colors';
import { STATUS_CHIP_CLASS, STATUS_CHIP_LABEL } from '../lib/statusChip';
import { formatHms } from '../lib/time';
import type { ListFooterKind } from '../lib/chartSample';
import { LIGHT_FOCUS_RING } from '../lib/constants';
import { rowLabel, useDisplayMode } from '../lib/displayMode';

interface Props {
  /** 그릴 줄 — 이미 잘려 온다. */
  traces: ReadonlyArray<TraceSummary>;
  footer: ListFooterKind;
  onShowMore: () => void;
}

// [R34 · 부록 A1.6] 칩 상수는 lib/statusChip.ts 로 옮겼다 — 끊긴 요청 칸 행이 같은 칩을 쓴다.

export function TraceList({ traces, footer, onShowMore }: Props): ReactNode {
  // 현재 dashboard 필터(service/live/range)를 trace 상세 URL에도 보존 →
  // 뒤로가기 시 history stack에 search가 살아 있어 자동 복원됨.
  const [searchParams] = useSearchParams();
  const search = searchAcrossRoutes(searchParams);
  const [displayMode] = useDisplayMode();

  // [R36/AC-R36-05-7 · 정정 DV-FE-3] 「더 보기」에 초점이 있던 채 끝 글로 바뀌면 끝 글로 옮긴다.
  //   안 옮기는 조건 = 지금 초점이 다른 요소에 있음(단추가 사라진 뒤 사용자가 검색 칸 등으로 옮김) → 받는 자리는 그 요소 그대로.
  //   단추가 끝 글 없이 사라지면(footer 'none') 표시만 지운다 → 받는 자리 = 목록 자리 래퍼(Dashboard 의 목록 초점 효과).
  const moreFocused = useRef(false);
  const endRef = useRef<HTMLParagraphElement | null>(null);
  useEffect(() => {
    if (footer === 'more') return;
    const had = moreFocused.current;
    moreFocused.current = false;
    if (footer === 'none' || !had) return;
    const active = document.activeElement;
    if (active === null || active === document.body) endRef.current?.focus({ preventScroll: true });
  }, [footer]);

  return (
    <div className="rounded-lg border border-stone-200 bg-white">
      <div className="flex items-center justify-between border-b border-stone-200 px-4 py-2">
        <h2 className="text-sm font-medium text-stone-900">Recent traces</h2>
        <span className="text-xs tabular-nums text-stone-500">최근 {traces.length}건</span>
      </div>
      <ul className="divide-y divide-stone-200">
        {traces.map((t) => {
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
      {footer !== 'none' && (
        <div className="flex justify-center border-t border-stone-200 px-4 py-2">
          {footer === 'more' ? (
            <button
              type="button"
              onClick={onShowMore}
              onFocus={() => {
                moreFocused.current = true;
              }}
              onBlur={(e) => {
                // 단추가 지워지며 나는 blur 는 「초점이 있었다」를 지우지 않는다(목록 자리 래퍼와 같은 규칙).
                if (e.target.isConnected) moreFocused.current = false;
              }}
              className={`min-h-11 rounded-md border border-stone-200 bg-white px-3 py-1.5 text-sm text-stone-900 hover:bg-stone-50 ${LIGHT_FOCUS_RING}`}
            >
              더 보기
            </button>
          ) : (
            <p ref={endRef} tabIndex={-1} className="text-center text-xs text-stone-500">
              {footer === 'endNone'
                ? '조건에 맞는 요청을 모두 보여 드렸어요.'
                : `최근 ${traces.length}건까지 보여 드려요. 더 앞의 요청은 검색어나 범위로 좁혀 주세요.`}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
