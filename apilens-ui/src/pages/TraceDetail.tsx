// Trace 상세 화면 (노드 그래프 + 고른 역 패널).
//
// [R34 · DD-R34-19 · UXD-R34-13 · 부록 B4.1] 옛 결정 「흰 머리 줄 / 그래프 / 범례 줄 / 카드 — 수직 4 row」(F2 fix³) →
//   R34 노선도에서 「어두운 띠(NavHeader) → 머리 줄(본문 첫 줄 · 옮긴 <header>) → 그래프 카드(범례 = 카드 머리) → 3칸 패널」로 바뀜.
//   그래프 방향은 가로 그대로(rankdir 'LR' · components/TraceGraph/layout.ts).
//   CLAUDE.md 「UI 디자인 철학」 인용: 「수평 시간 흐름 — 왼쪽=시작점(브라우저), 오른쪽=DB/외부 API. 수직 레이아웃 절대 안 씀」
//   — 쪽 배치가 위아래로 쌓여도 노드 그래프 방향은 가로다(F2 fix³ AC-05-2 의 의미 분리 그대로).
//
// BL-08 사용자 노출 메시지 정책:
// - trace 404 → "trace를 불러올 수 없습니다."
// - 5xx / network → "네트워크 오류가 발생했습니다. 잠시 후 다시 시도해주세요."
// - BE 본문(error.message) 절대 노출 금지 (NFR-07).
//
// BL-06 sidebar 토글 머신:
//   null/A 클릭 → A / A/A 클릭 → null / A/B 클릭 → B / pane → null / ESC → null
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { searchAcrossRoutes } from '../lib/routeSearch';
import type { SpanDetail } from '../types/api';
import { ApiError } from '../api/client';
import { TraceNotFoundError, fetchTraceDetail } from '../api/traces';
import { formatDuration } from '../lib/format';
import { detailHeadLabel, useDisplayMode } from '../lib/displayMode';
import { SLOW_THRESHOLD_MS } from '../lib/colors';
import { TraceGraph } from '../components/TraceGraph';
import { Legend } from '../components/TraceGraph/Legend';
import { SelectedSpanCard } from '../components/SelectedSpanCard';
import { NavHeader } from '../components/NavHeader';

/**
 * Mockup 박제: SelectedSpanCard 헤더의 " · 1 child slow" 요약 계산.
 * 직접 자식(parentSpanId === span.spanId) 중:
 *   - status === ERROR  → "{n} child error"
 *   - status !== ERROR && duration > SLOW_THRESHOLD_MS → "{n} child slow"
 * 둘 다 0이면 undefined (헤더에서 미표시).
 */
function computeChildSummary(
  span: SpanDetail | null,
  spans: ReadonlyArray<SpanDetail>,
): string | undefined {
  if (!span) return undefined;
  const children = spans.filter((s) => s.parentSpanId === span.spanId);
  if (children.length === 0) return undefined;
  let errorCount = 0;
  let slowCount = 0;
  for (const c of children) {
    if (c.status === 'ERROR') {
      errorCount++;
    } else if (c.endTime - c.startTime > SLOW_THRESHOLD_MS) {
      slowCount++;
    }
  }
  const parts: string[] = [];
  if (errorCount > 0) parts.push(`${errorCount} child error`);
  if (slowCount > 0) parts.push(`${slowCount} child slow`);
  return parts.length > 0 ? parts.join(', ') : undefined;
}

// [Phase R36] AC-R36-03-2/AC-R36-03-14 — 머리 글자는 lib/displayMode.ts 의 `detailHeadLabel` 이 고른다: 주소가 있으면 고른
//   표시 방식대로 주소 / 줄인 이름, 없으면 줄인 이름. 사용자 명시 결정(UQ-R36-5 「상세 머리도 선택을 따름」 · 비협상).
//   CLAUDE.md 「UI 디자인 철학」 수평 시간 흐름 그대로(그래프 무접촉). 밖으로 나간 호출(CLIENT) 뿌리의 글자는 R31 그대로다.

function TraceErrorState({ error }: { error: unknown }): ReactNode {
  // status code로만 분기 — BE 본문 노출 금지.
  let message = '네트워크 오류가 발생했습니다. 잠시 후 다시 시도해주세요.';
  if (error instanceof TraceNotFoundError) {
    message = 'trace를 불러올 수 없습니다.';
  } else if (error instanceof ApiError && error.status === 404) {
    message = 'trace를 불러올 수 없습니다.';
  }
  return (
    <div role="alert" className="flex h-full items-center justify-center">
      <p className="text-sm text-stone-500">{message}</p>
    </div>
  );
}

function TraceLoadingState(): ReactNode {
  return (
    <div role="status" className="flex h-full items-center justify-center">
      <p className="text-sm text-stone-500">불러오는 중...</p>
    </div>
  );
}

export function TraceDetail(): ReactNode {
  const { traceId } = useParams<{ traceId: string }>();
  const [selectedSpanId, setSelectedSpanId] = useState<string | null>(null);
  // dashboard 필터(service/live/range)를 보존해서 뒤로가기 시 자동 복원되게 함.
  // `<Link to="/">` 만 쓰면 search가 비워져 dashboard가 reset 상태로 mount된다.
  const [searchParams] = useSearchParams();
  const [displayMode] = useDisplayMode();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['trace', traceId],
    queryFn: ({ signal }) => fetchTraceDetail(traceId!, signal),
    enabled: !!traceId,
    staleTime: 60_000,
    retry: (failureCount, err) => {
      if (err instanceof TraceNotFoundError) return false;
      if (err instanceof ApiError && err.status === 404) return false;
      return failureCount < 1;
    },
  });

  // ESC 닫기 (BL-06).
  useEffect(() => {
    const handler = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setSelectedSpanId(null);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const trace = data?.trace;
  const spans = data?.spans ?? [];
  const selectedSpan = spans.find((s) => s.spanId === selectedSpanId) ?? null;
  const isErr = trace?.status === 'ERROR' || trace?.hasError === true;
  const head = trace ? detailHeadLabel(trace, spans, displayMode) : null;

  return (
    <div className="flex h-full flex-col bg-stone-50">
      {/* [R34 · DD-R34-19] 띠 얹기 — 다른 화면과 같은 어두운 띠(메뉴 링크는 searchAcrossRoutes 로 조건을 넘긴다 · HV-R34-5). */}
      <NavHeader />
      <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* [R34 · DD-R34-19 정정(screen:DVS-R34-14)] 옮긴 머리 줄 — 요소 이름 · h-14 · ml-auto 그대로 · shrink-0 더함 ·
            bg-white · border-b 뺌(밝은 본문 첫 줄). TraceDetailHeader.test.tsx 0줄 고침. */}
        <header className="flex h-14 shrink-0 items-center gap-3 px-6">
          <Link
            to={{ pathname: '/', search: searchAcrossRoutes(searchParams) }}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-stone-600 hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-stone-900"
            aria-label="Back to dashboard"
          >
            ←
          </Link>
          {/* 옛 시안에서 온 차례 · R34 에서도 그대로: ← back  trace <short-id>  <METHOD> <path>  ─── duration · status */}
          {/* [Phase AB / R31] AC-R31-37/38/39/40 · DD-R31-22 — 머리글 한 줄 끝 줄임(백로그 AR-R29-21 결함 ① ②).
              이름 칸 = min-w-0 truncate(줄이면 「…」 · 한 줄 · h-14 그대로) + 마우스 올림 글 = trace.rootOperation 원문.
              [R36] 주소가 있으면 올림 글은 두 줄 — 보이는 쪽 전체 · 반대쪽(AC-R36-03-5).
              양옆 칸(trace 짧은 번호 · 오른쪽 걸린 시간 · 상태 · ERR) = shrink-0 — 긴 이름이 그 칸을 밀어내지 않게. */}
          {traceId && (
            <span className="shrink-0 font-mono text-xs text-stone-500">
              trace {traceId.slice(0, 8)}
            </span>
          )}
          {/* [R35 · UC-R35-02 · PB :236(QR-R34-5 · BL-R34-RA-4)] 화면 제목 구실 요소를 h1 로 올린다 — 글자 · 클래스 · title 그대로.
              새 낭독 전용 글자는 만들지 않는다(제목 구실 요소가 있으므로 UC-R35-02 의 「없으면」 갈래가 아님). */}
          <h1
            className="min-w-0 truncate font-mono text-2xl font-semibold text-stone-900"
            title={head?.title}
          >
            {head?.text ?? 'Trace'}
          </h1>
          <span className="ml-auto flex shrink-0 items-center gap-3 font-mono text-sm text-stone-500">
            {trace && (
              <>
                <span>{formatDuration(trace.durationMs)}</span>
                <span>·</span>
                <span>{trace.status}</span>
                {isErr && (
                  <span className="rounded bg-status-error-strong px-2 py-0.5 text-xs font-semibold text-white">
                    ERR
                  </span>
                )}
              </>
            )}
          </span>
        </header>

        {/* 그래프 카드 — 범례 = 카드 머리(UXD-R34-13) · 최소 높이 360px(D-06 승계).
            [R34 스모크 보충 · SM-R34-13] 띠(56)를 얹어 아래 패널(상한 45vh)이 창 밖으로 밀렸다(1280×800 44px · 1024×768 62px).
            최소 높이 = min(360px, 55vh − 140px) — 140 = 띠 56 + 머리 줄 56 + 패널 위 틈 12 + 아래 틈 16.
            창이 낮으면 그래프 쪽이 줄고 패널(하한 200 · 상한 45vh)은 그대로 창 안에 다 보인다. 900 높이 이상은 거의 360 그대로. */}
        <div className="mx-4 flex min-h-[min(360px,calc(55vh_-_140px))] flex-1 flex-col overflow-hidden rounded-[10px] border border-stone-200 bg-white">
          {!isLoading && !isError && data && spans.length > 0 && (
            <div className="shrink-0 border-b border-stone-200 px-4 py-2">
              <Legend />
            </div>
          )}
          <div className="min-h-0 flex-1">
            {isLoading && <TraceLoadingState />}
            {isError && <TraceErrorState error={error} />}
            {!isLoading && !isError && data && (
              <TraceGraph
                spans={spans}
                selectedSpanId={selectedSpanId}
                onSelectSpan={setSelectedSpanId}
                traceId={traceId ?? ''}
              />
            )}
          </div>
        </div>

        {/* 3칸 패널 — 외피 항상 그려짐 (자리 유지), 콘텐츠만 분기 (AC-02-2) */}
        {!isLoading && !isError && data && spans.length > 0 && traceId && (() => {
          const summary = computeChildSummary(selectedSpan, spans);
          return (
            <SelectedSpanCard
              traceId={traceId}
              span={selectedSpan}
              className="mx-4 mt-3 mb-4 shrink-0"
              {...(summary !== undefined ? { childSummary: summary } : {})}
            />
          );
        })()}
      </main>
    </div>
  );
}
