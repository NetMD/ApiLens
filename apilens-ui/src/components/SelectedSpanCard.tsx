// SelectedSpanCard — Trace 상세의 3칸 패널(속성 · PAYLOAD IN · PAYLOAD OUT).
//
// [R34 · UXD-R34-20~UXD-R34-23 · 부록 B4.2] 옛 결정 「그래프 아래 회색 카드 한 장 · 속성과 payload 를 위아래로」(F2 fix³) →
//   R34 노선도에서 「머리 띠 + 3칸 패널(1,280px 이상 세 칸 나란히 · 768~1,279px 윗단 속성 + 아랫단 IN · OUT · 그 아래 쌓기)」로 바뀜.
//   이름 · 받는 값은 그대로(소비처 = pages/TraceDetail.tsx 하나).
//   옛 결정 「왼쪽 4px 줄 오류 상자」 → 독립 부품 components/ExceptionBox.tsx(그래프 끊긴 역 상자와 같은 부품 · 속성 칸 맨 위).
//
// 잃지 않을 것(본편 §6.5 · AC-R34-04-25~AC-R34-04-27): 속성 묶음 넷 · 오류 상자 · 자식 요약(머리 둘째 줄) ·
//   payload 접기와 「더 보기」 · 높이 하한 200px · 상한 45vh(패널 전체).
//
// BL-09 Attributes 그룹 분류:
//   1. HTTP : lib/spanLabels.ts 의 HTTP_KEYS 차례 — 메서드 → URL → 외부 호출 상대 주소 → 상대 포트 → route → 상태 코드
//             ([Phase AB / R31] AC-R31-32 · DD-R31-23 — 상대 주소 · 포트 두 키가 「Other」 로 떨어지지 않게 더함 · 키 글자는 그 파일에만)
//   2. DB   : db.statement / db.parameters / db.rows_affected / db.connection
//   3. (exception.* 는 Other에서 제외 — ExceptionBox 전용)
//   4. Code : code.namespace / code.function
//   5. Other: 위에 매칭되지 않은 모든 키, ASC 정렬
//   빈 그룹은 숨김 (AC-06-5).
//
// ERROR 시: 머리 띠 = 옅은 오류 바탕(토큰 bg-status-error-tint) · 속성 칸 맨 위 = ExceptionBox(타입 줄 · 메시지 · stack trace).
//   stacktrace 부재 시 "(stacktrace not captured)" graceful (R5).
import type { ReactNode } from 'react';
import { useId, useLayoutEffect, useRef } from 'react';
import { useOverflowTabStop } from '../hooks/useOverflowTabStop';
import type { SpanDetail } from '../types/api';
import { formatDuration, shortenOperation } from '../lib/format';
import { HTTP_KEYS } from '../lib/spanLabels';
import { ExceptionBox } from './ExceptionBox';
import { PayloadView } from './PayloadView';
import { spanKindDotClass } from './TraceGraph/nodeBox';

interface Props {
  traceId: string;
  // [Phase F2 fix³] AC-02-1/AC-02-5: span 미선택 시 null → placeholder 분기 (사용자 명시 비협상)
  span: SpanDetail | null;
  // 외부 컨테이너 margin/spacing 제어용 className (TraceDetail 에서 mx-4 mt-3 mb-4 shrink-0 전달)
  className?: string;
  /**
   * 옛 시안에서 온 규칙 · R34 에서도 그대로: 머리 둘째 줄 " · 1 child slow" 같은 child 요약. TraceDetail에서 계산해 전달.
   * children 없거나 정상이면 undefined.
   */
  childSummary?: string;
}

interface AttrGroup {
  label: string;
  entries: Array<[string, unknown]>;
}

// HTTP_KEYS 는 lib/spanLabels.ts 에서 import ([Phase AB / R31] AC-R31-41 — 키 글자 한 곳).
const DB_KEYS = ['db.statement', 'db.parameters', 'db.rows_affected', 'db.connection'];
const CODE_KEYS = ['code.namespace', 'code.function'];

/** BL-09 그룹 분류. exception.* 는 ExceptionBox로 별도 렌더되므로 Other에서도 제외. */
function groupAttributes(attrs: Record<string, unknown>): AttrGroup[] {
  const http: Array<[string, unknown]> = [];
  const db: Array<[string, unknown]> = [];
  const code: Array<[string, unknown]> = [];
  const other: Array<[string, unknown]> = [];

  Object.entries(attrs).forEach(([k, v]) => {
    if (k.startsWith('exception.')) return;
    if (HTTP_KEYS.includes(k)) http.push([k, v]);
    else if (DB_KEYS.includes(k)) db.push([k, v]);
    else if (CODE_KEYS.includes(k)) code.push([k, v]);
    else other.push([k, v]);
  });

  // HTTP/DB/Code는 정의 순서 유지(매핑 키 배열의 indexOf), Other는 ASC.
  http.sort(([a], [b]) => HTTP_KEYS.indexOf(a) - HTTP_KEYS.indexOf(b));
  db.sort(([a], [b]) => DB_KEYS.indexOf(a) - DB_KEYS.indexOf(b));
  code.sort(([a], [b]) => CODE_KEYS.indexOf(a) - CODE_KEYS.indexOf(b));
  other.sort(([a], [b]) => a.localeCompare(b));

  return [
    { label: 'HTTP', entries: http },
    { label: 'DB', entries: db },
    { label: 'Code', entries: code },
    { label: 'Other', entries: other },
  ];
}

function formatAttrValue(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  try {
    return JSON.stringify(v, null, 2);
  } catch {
    return String(v);
  }
}

function AttributesSection({ attrs }: { attrs: Record<string, unknown> }): ReactNode {
  const groups = groupAttributes(attrs);
  return (
    <div className="space-y-3">
      {groups.map(
        (g) =>
          g.entries.length > 0 && (
            <div key={g.label}>
              <h3 className="mb-1 text-xs font-semibold uppercase text-stone-500">
                {g.label}
              </h3>
              <dl className="space-y-1 font-mono text-xs">
                {g.entries.map(([k, v]) => (
                  <div key={k} className="flex gap-2">
                    <dt className="shrink-0 text-stone-500">{k}</dt>
                    <dd className="break-all text-stone-900">{formatAttrValue(v)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ),
      )}
    </div>
  );
}

// [R34 · 부록 B4.2] 패널 틀 — 고른 역 없음 · 있음 두 갈래가 같은 틀을 써서 자리가 안 흔들린다.
//   높이 하한 200px · 상한 45vh 는 옛 카드 값 승계(AC-R34-04-27) · 1,280px 이상에서는 칸마다 세로 굴림.
const FRAME =
  'flex min-h-[200px] max-h-[45vh] flex-col overflow-auto rounded-[10px] border border-stone-200 bg-white xl:overflow-hidden';
const FOCUS_RING = 'focus-visible:outline-3 focus-visible:outline-stone-900';

export function SelectedSpanCard({
  traceId,
  span,
  className = '',
  childSummary,
}: Props): ReactNode {
  const attrHeadId = useId();
  // [R35 · 정정 DVC-R35-10 · PB :238] 이름 줄 탭 정지 = 넘칠 때만(xl 에서 높이 상한 안 굴림이 생길 때만 닿게).
  //   R34 에는 늘 tabIndex 0 이었다 — 굴릴 것 없는 빈 정지를 걷는다. 훅은 이른 반환 앞에서 부른다(빈 갈래는 ref 없음 = 안 넘침).
  const nameBoxRef = useRef<HTMLDivElement | null>(null);
  const nameTabStop = useOverflowTabStop(nameBoxRef, 'Selected span name');
  // [R35 · PB :248 외부 이월 ⑤(CX-R1-1)] 다른 역을 고르면 이름 줄 요소가 재사용돼 굴림 위치가 옛 역의 값으로 남았다
  //   (B 의 첫 글자가 상자 밖) → 고른 역이 바뀔 때마다 이름 줄 굴림을 맨 위로. 칠하기 전에 맞춰 한 프레임 어긋남 0.
  const spanId = span?.spanId ?? null;
  useLayoutEffect(() => {
    if (nameBoxRef.current !== null) nameBoxRef.current.scrollTop = 0;
  }, [spanId]);

  // [Phase F2 fix³] AC-02-1, AC-02-5 — span 미선택 시 placeholder 렌더 (글자 그대로)
  if (!span) {
    return (
      <section
        className={`${FRAME} items-center justify-center ${className}`.trim()}
        aria-label="Selected span placeholder"
      >
        <p className="text-xs italic text-stone-400 text-center">
          Click a node to see details
        </p>
      </section>
    );
  }

  const isError = span.status === 'ERROR';
  const durationMs = span.endTime - span.startTime;
  return (
    <section className={`${FRAME} ${className}`.trim()} aria-label="Selected span details">
      <header className={`shrink-0 border-b border-stone-200 px-4 py-3 ${isError ? 'bg-status-error-tint' : ''}`.trim()}>
        {/* [Phase AB / R31] AC-R31-34/35/36 · DD-R31-23 — 보이는 글자 = shortenOperation 결과 전체(줄이지 않고 break-all 줄바꿈 그대로) ·
            마우스 올림 글 = operation 이름 원문. [R34] 글자 크기 text-sm → text-base · 앞에 종류 점(빈 span · 글자 0).
            [R34 · 재작업 1 · K-1(CX-3) · AC-R34-04-15 「역 하나 · 둘짜리 trace 에서 범례 · 역 · 3칸 패널이 겹치거나 잘리지 않는다」]
            xl 에서는 패널 틀이 굴림을 막고 머리가 shrink-0 이라, 길이가 안 묶인 이름(1,625자 이상 · 1280×720)이
            세 칸 격자의 높이를 다 먹었다 → 이름 줄에만 높이 상한(3줄 = 4.5rem)을 두고 그 안에서 세로로 굴린다.
            이름은 줄이지 않는다(DD-R31-23 그대로) · title 원문 그대로 · 빈 갈래(같은 패널 틀) 꼴은 안 바뀐다.
            tabIndex 0 = 굴림 자리를 키보드로도 닿게(머리 이름 → 속성 칸 → IN → OUT 차례) — [R35] 넘칠 때만(아래 훅). xl 밑에서는 상한이 없어 패널 전체가 굴린다. */}
        <div
          ref={nameBoxRef}
          {...nameTabStop}
          className={`font-mono text-base font-medium text-stone-900 break-all xl:max-h-[4.5rem] xl:overflow-y-auto ${FOCUS_RING}`}
          title={span.operationName}
        >
          <span
            aria-hidden="true"
            className={`mr-2 inline-block size-3 rounded-full align-middle ${spanKindDotClass(span.spanKind)}`}
          />
          {shortenOperation(span.operationName)}
        </div>
        <div className="mt-0.5 font-mono text-xs text-stone-500">
          {formatDuration(durationMs)} · {span.status}
          {childSummary !== undefined && <> · {childSummary}</>}
        </div>
      </header>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:min-h-0 xl:flex-1 xl:grid-cols-3 xl:grid-rows-[minmax(0,1fr)]">
        {/* [R34 · screen:DVS-R34-12] 속성 칸 = 키보드 굴림 자리(tabIndex 0) · role="region" + 「속성」 머리 id 로 이름. 머리는 h2
            (h3 이면 속성 묶음 머리 셈이 4 → 5 가 된다). */}
        <div
          tabIndex={0}
          role="region"
          aria-labelledby={attrHeadId}
          className={`p-4 md:col-span-2 xl:col-span-1 xl:overflow-auto ${FOCUS_RING}`}
        >
          <h2 id={attrHeadId} className="mb-2 text-xs font-semibold text-stone-500">
            속성
          </h2>
          {isError && <ExceptionBox attrs={span.attributes} className="mb-3" />}
          <AttributesSection attrs={span.attributes} />
        </div>
        <div className="border-t border-stone-200 p-4 md:border-r xl:border-t-0 xl:border-r-0 xl:border-l xl:overflow-auto">
          <PayloadView traceId={traceId} spanId={span.spanId} direction="in" />
        </div>
        <div className="border-t border-stone-200 p-4 xl:border-t-0 xl:border-l xl:overflow-auto">
          <PayloadView traceId={traceId} spanId={span.spanId} direction="out" />
        </div>
      </div>
    </section>
  );
}
