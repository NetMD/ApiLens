// 커스텀 SpanNode — React Flow에서 type='span'으로 등록.
//
// [R34 · DD-R34-20 · 부록 B1.2] 옛 결정 「SVG 원형 + 라벨 위 + 선택 알약 아래 + 원 크기 = 걸린 시간」(F2 · F2 fix) →
//   R34 노선도에서 「HTML 알약 단추 하나(종류 점 + 이름 두 줄) · 폭 = 글자 칸 수(nodeBox.ts)」로 바뀜.
//   고름 표시 = 겹 고리(흰 틈 4px + 잉크색 3px) + aria-pressed(옛 결정 「파란 외곽 원 + 아래 알약」 → UXD-R34-15).
//   색은 토큰 클래스(border-span-* · bg-span-* · border-status-error)만 — 날 hex 0(DD-R34-17).
// 선택의 길은 하나다(DG-R34-5): 단추에는 누름 처리기를 달지 않는다 — 단추의 누름 사건(마우스 · Enter · Space)이
//   React Flow 겉 틀로 올라가 onNodeClick 토글을 탄다(TraceGraph/index.tsx · 겉 틀 초점은 nodesFocusable={false}).
// CLAUDE.md 「UI 디자인 철학」 인용: 「에러 시 stack trace 즉시 표시 — 노드가 빨갛게 멈추고 옆에 에러 박스」.
//   끊긴 역 = 테두리 3px 오류 색 + 옅은 오류 바탕 + 속 빈 고리 점 + 붙은 아래 오류 상자(「옆」 → 「붙은 아래」 읽기 · DJ-R34-3).
import type { MouseEvent, ReactNode } from 'react';
import type { NodeProps } from '@xyflow/react';
import { Handle, Position } from '@xyflow/react';
import type { SpanDetail } from '../../types/api';
import { CLIENT_SECONDARY_MAX_CHARS, clientCallText, truncateEnd } from '../../lib/spanLabels';
import { ExceptionBox } from '../ExceptionBox';
import {
  BROKEN_BOX_MAX_H,
  BROKEN_BOX_W,
  BROKEN_GAP,
  LOWER_LINE_H,
  LOWER_LINE_TOP,
  NODE_H,
  brokenTail,
  labelLines,
  nodeBox,
  spanKindBorderClass,
  spanKindDotClass,
} from './nodeBox';
import type { SpanFlowNode } from './types';

/**
 * 역 아래 줄 — spanKind 별 부가 정보 한 줄("POST /api/orders", "SQL INSERT").
 * 옛 시안(docs/mockups/apilens_trace_detail_node_graph.html line 39-42, 65-67)에서 온 규칙 · R34 노선도에서도 그대로.
 *
 *   - SERVER : http.method + path
 *   - DB     : "SQL <KIND>" (SELECT/INSERT/UPDATE/DELETE) — mybatis 주석 prefix 제거
 *   - CLIENT : 메서드 + 호스트:포트 + 경로를 31 글자로 끝 자름 (R31 · 아래 CLIENT 갈래 주석) · 속성이 없으면 undefined
 *   - 그 외(INTERNAL · UI_EVENT) : undefined (아래 줄 없음)
 *
 * duration / status 같은 메트릭은 패널 머리에 따로 보이므로 아래 줄에 겹쳐 싣지 않는다.
 */
function secondaryLabel(span: SpanDetail): string | undefined {
  // [Phase AB / R31] AC-R31-25/AC-R31-27/AC-R31-28 — 외부 호출(CLIENT) 노드 아래 줄. 사용자 명시 비협상 결정(UD-R31-6).
  //   프리브리프 UD-R31-6 원문(글자 그대로): 「UI = 노드 그래프 끝 외부 노드(수평 흐름 · 노드 시간 강조 안 함 · 에러 시 stack trace 박스) + 상세 패널에 호스트·경로·상태 코드」
  //   PM GA-R31-12(비협상 · UD-R31-6): 「그래프 노드 아래 줄: 보이는 글자 = 줄인 꼴 · `title` = 전체 · 띄어쓰기 없는 긴 경로 1행에서 가로 넘침 없음」
  //   기획 [보충] AC-R31-25: 「노드 아래 줄 보이는 글자에 메서드 · 호스트 · 경로가 있다(예 `POST 192.0.2.39:1234/v1/chat/completions`). 메서드 + 공백 + 호스트:포트가 28자 이하(BV-R31-03 · 12 · 13)면 호스트:포트 전체가 보이고 줄임은 경로에서만 · 넘으면(BV-R31-02 · 04) 메서드 + 호스트 첫 8자 이상 + `…`(UC-R31-3) · 포트 키가 없으면 `:{포트}` 를 통째로 빼고 `:undefined` · `:-1` · 끝 콜론 `h:/` 0(BV-R31-06)」
  //   기획 AC-R31-27: 「노드 마우스 올림 글(`title`) = 줄이지 않은 전체(메서드 · 호스트:포트 · 경로가 다 있음)」 — 바깥 틀 title={span.operationName} 그대로.
  //   기획 [보충] AC-R31-28: 「BV-R31-01 경로에서 노드 아래 줄이 노드 틀 폭(`NODE_W` 180) 안 — 이웃 열 노드 글자와 안 겹친다」
  //   CLAUDE.md 「UI 디자인 철학」 인용: 「수평 시간 흐름 — 왼쪽=시작점(브라우저), 오른쪽=DB/외부 API」 · 「node duration은 시각적으로 강조 안 함」.
  //   수단 = 설계 DD-R31-21(글자 수 상한 31 · `<text>` 하나 · 줄 나눔 0 — SVG 는 스스로 줄을 안 바꾼다).
  //   고정 시험 = src/components/TraceGraph/__tests__/SpanNode.test.tsx TC-R31-73 · 75 · 76 · 81 + src/test/spanLabels.test.ts TC-R31-61 · 65~67.
  if (span.spanKind === 'CLIENT') {
    const call = clientCallText(span.attributes);
    return call === undefined ? undefined : truncateEnd(call, CLIENT_SECONDARY_MAX_CHARS);
  }
  if (span.spanKind === 'SERVER') {
    const method = span.attributes['http.method'];
    const route = span.attributes['http.route'];
    const url = span.attributes['http.url'];
    const path = typeof route === 'string' ? route : typeof url === 'string' ? url : null;
    if (typeof method === 'string' && path !== null) {
      let cleanPath = path;
      try {
        cleanPath = new URL(path).pathname;
      } catch {
        // path가 이미 pathname 형태인 경우 그대로
      }
      return `${method} ${cleanPath}`;
    }
  }
  if (span.spanKind === 'DB') {
    const statement = span.attributes['db.statement'];
    if (typeof statement === 'string') {
      // /* MapperName.method */ 같은 mybatis 주석 prefix 제거 후 첫 단어 추출
      const trimmed = statement.replace(/^\/\*[^*]*\*\/\s*/, '').trim();
      const firstWord = trimmed.split(/\s+/)[0]?.toUpperCase();
      if (firstWord && ['SELECT', 'INSERT', 'UPDATE', 'DELETE'].includes(firstWord)) {
        return `SQL ${firstWord}`;
      }
    }
  }
  return undefined;
}

/** [R34 · 부록 B2.3] 그래프 안 오류 상자 자리 — 알약 아래 틈 8px · 폭 320 · 높이 상한 168(안에서 세로 굴림). */
function BrokenBox({ span, top }: { span: SpanDetail; top: number }): ReactNode {
  // 상자 안 누름은 역 고름으로 올리지 않는다(DD-R34-20 ③) · nowheel · nopan = 상자 안 굴림 · 끌기 · 두 번 누름을 그래프와 뗀다.
  const stop = (e: MouseEvent): void => e.stopPropagation();
  return (
    <div
      role="alert"
      className="nowheel nopan absolute left-0 select-text"
      style={{ top }}
      onClick={stop}
      onDoubleClick={stop}
    >
      <ExceptionBox
        attrs={span.attributes}
        tail={brokenTail(span.spanKind)}
        tabIndex={0}
        className="cursor-text overflow-y-auto"
        style={{ width: BROKEN_BOX_W, maxHeight: BROKEN_BOX_MAX_H }}
      />
    </div>
  );
}

export function SpanNode({ data, selected }: NodeProps<SpanFlowNode>): ReactNode {
  const { span, broken } = data;
  const box = nodeBox(span, broken);
  const [line1, line2] = labelLines(span);
  const secondary = secondaryLabel(span);
  const boxTop = NODE_H + (secondary ? LOWER_LINE_H : 0) + BROKEN_GAP; // 68 또는 86 — 덩이 높이 254 안
  // 끊긴 역은 덩이가 알약보다 넓다 — 오른쪽 손잡이를 알약 끝에(보통 역 = 0).
  const rightOffset = box.width - box.pillWidth;
  const pillClass = [
    'flex items-center gap-2.5 rounded-[30px] text-left cursor-pointer',
    'focus-visible:outline-3 focus-visible:outline-stone-900',
    // [R34 스모크 보충 · SM-R34-14] 고른 역의 초점 고리는 알약 안쪽(offset −6)에 — 바깥 offset 9 는 알약 아래 12px 까지 내려와
    //   아래 줄 글자를 그었다. 겹 고리(흰 틈 4 + 잉크 3 · UXD-R34-15)는 그대로 · 바깥 끝 = 알약 아래 7px.
    selected
      ? 'ring-3 ring-stone-900 ring-offset-4 ring-offset-white focus-visible:outline-offset-[-6px]'
      : 'focus-visible:outline-offset-3',
    broken
      ? 'border-[3px] border-status-error bg-status-error-tint px-2.5'
      : `border-2 ${spanKindBorderClass(span.spanKind)} bg-white px-[11px]`,
  ].join(' ');
  return (
    <div className="relative" style={{ width: box.width, height: box.height }}>
      {/*
       * React Flow 손잡이 넷 — 보이지 않음. 부모-자식 두 갈래(단일 경로 = 가는 선 위 26 + 돌아오는 선 아래 34 ·
       *   분기 = 한 선 양쪽 화살촉)는 layout.ts 가 고른다.
       * [R34 · 부록 B1.3] 오른쪽 손잡이는 알약 끝(`right` = 덩이 폭 − 알약 폭) — 끊긴 역에서 자식 선이 상자 끝이 아니라 알약 끝에서 나간다.
       */}
      <Handle id="in" type="target" position={Position.Left} style={{ top: 26, opacity: 0, pointerEvents: 'none' }} />
      <Handle id="out-rev" type="source" position={Position.Left} style={{ top: 34, opacity: 0, pointerEvents: 'none' }} />
      <div className="relative" style={{ width: box.pillWidth, height: NODE_H }} title={span.operationName}>
        <button
          type="button"
          aria-label={span.operationName}
          aria-pressed={selected}
          className={pillClass}
          style={{ width: box.pillWidth, height: NODE_H }}
        >
          <span
            aria-hidden="true"
            className={
              broken
                ? 'size-3 shrink-0 rounded-full border-2 border-status-error'
                : `size-3 shrink-0 rounded-full ${spanKindDotClass(span.spanKind)}`
            }
          />
          <span className="min-w-0 flex-1 font-mono text-[12.5px] leading-[18px] text-stone-900">
            <span className="block truncate font-semibold">{line1}</span>
            {line2 !== null && <span className="block truncate">{line2}</span>}
          </span>
        </button>
        {selected && (
          <span
            aria-hidden="true"
            className="absolute -right-2 -top-2.5 rounded-full bg-stone-900 px-2 text-[10px] font-medium leading-5 text-white"
          >
            selected
          </span>
        )}
      </div>
      {secondary && (
        <p
          className="absolute left-0 truncate text-center font-mono text-[11px] leading-4 text-stone-500"
          style={{ top: NODE_H + LOWER_LINE_TOP, width: box.pillWidth }}
        >
          {secondary}
        </p>
      )}
      {broken && <BrokenBox span={span} top={boxTop} />}
      <Handle
        id="out"
        type="source"
        position={Position.Right}
        style={{ top: 26, right: rightOffset, opacity: 0, pointerEvents: 'none' }}
      />
      <Handle
        id="in-rev"
        type="target"
        position={Position.Right}
        style={{ top: 34, right: rightOffset, opacity: 0, pointerEvents: 'none' }}
      />
    </div>
  );
}
