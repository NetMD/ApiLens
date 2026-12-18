// dagre 기반 LR(left-right) 자동 레이아웃.
//
// 고정 값 (CLAUDE.md UI 디자인 철학):
//   rankdir = 'LR' (수직 레이아웃 절대 금지)
//   NODESEP = 70, RANKSEP = 150 (v0.1.1 「한 점에 뭉침」 해소 값 · R34 에서도 그대로 · 본편 §6.3)
// CLAUDE.md 「UI 디자인 철학」 인용: 「수평 시간 흐름 — 왼쪽=시작점(브라우저), 오른쪽=DB/외부 API. 수직 레이아웃 절대 안 씀」.
//
// [R34 · DD-R34-21 · DD-R34-22] 옛 결정 「노드 폭 고정 180 × 60」(F2) → R34 노선도에서 역마다 글자 칸 수 폭
//   (160~264 · nodeBox.ts) · 끊긴 역 덩이 = max(역 폭, 320) × 254 로 바뀜. dagre 는 역마다 받은 폭으로 열 간격을 지킨다.
// [R34 · DD-R34-23] 옛 결정 「선 색 = 자식 자신이 ERROR 면 빨강 · 아니면 회색」 → R34 노선도에서 「선 색 = 오류 경로
//   (자신이나 자손에 ERROR)」 · 응답 선과 양방향 화살촉 판정은 지금 조건(자식 자신이 ERROR) 그대로 — 두 변수로 가른다(DG-R34-6).
//   굵기 2 → 3 · 화살촉 크기 12 → 8(단위 = 선 굵기라 그려지는 크기 24px 그대로 · 부록 B1.5 ⑦).
//
// dagre는 CJS-only 패키지 (Vite 6 esModuleInterop으로 default import 자동 처리).
//
// 선 색은 SVG 속성이라 CSS 변수 대신 토큰 값의 미러(lib/colors.ts)를 쓴다 — 미러와 토큰이 같은지는 test/colors.test.ts.
import dagre from 'dagre';
import { MarkerType } from '@xyflow/react';
import type { SpanDetail } from '../../types/api';
import { INK_HEX, STATUS_HEX } from '../../lib/colors';
import { NODE_H, NODE_MAX_W, NODE_MIN_W, nodeBox } from './nodeBox';
import type { LayoutResult, SpanFlowEdge, SpanFlowNode } from './types';

// (v0.1.1) Edge 라벨은 사용자 피드백으로 폐기. 응답 정보는 SpanEdge의 hover popup
// (PAYLOAD IN/OUT)으로 대체.

// nodesep: 같은 column(같은 depth) 노드 vertical 간격.
// ranksep: 인접 column 노드 horizontal 간격.
// 사용자 명시: "한 점에 뭉침" — 4개 자식으로 분기되는 곡선이 부모 옆 좁은 영역에 모임 →
// ranksep 늘려 horizontal 거리 확보, nodesep도 살짝 늘려 분기 각도 여유.
const NODESEP = 70;
const RANKSEP = 150;

// [R34 · screen:DVS-R34-8] 보통 선 = 잉크색(stone-900 토큰의 미러) · 오류 경로 선 = 상태 오류 색 미러.
const EDGE_STROKE_INK = INK_HEX;
const EDGE_STROKE_ERROR = STATUS_HEX.error;
const EDGE_STROKE_WIDTH = 3;
const MARKER_SIZE = 8;

/**
 * spans 평면 배열 → dagre LR 자동 레이아웃 결과.
 *
 * 규칙:
 * - parentSpanId === null → root (BL-01). 다중 root 모두 표시.
 * - parentSpanId !== null 이지만 그 spanId가 spans 안에 없는 경우 → orphan,
 *   다중 root로 처리(엣지 미생성, BL-02).
 * - spans 빈 배열 → { nodes: [], edges: [] }.
 * - dagre 좌표는 노드 중심점 — React Flow는 좌상단 기준이라 역마다의 덩이 폭/2 · 높이/2 를 빼서 변환.
 * - 끊긴 역 = 상태가 ERROR 이고 ERROR 인 직접 자식이 없는 역(떠돌이는 자식으로 안 셈 · 부록 B2.1).
 *
 * 인덱스 0번 = root 가정 절대 금지 (BL-01).
 */
export function computeLayout(
  spans: ReadonlyArray<SpanDetail>,
  traceId = '',
): LayoutResult {
  if (spans.length === 0) {
    return { nodes: [], edges: [] };
  }

  const knownIds = new Set(spans.map((s) => s.spanId));

  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: 'LR', nodesep: NODESEP, ranksep: RANKSEP });
  g.setDefaultEdgeLabel(() => ({}));

  // [R34 · 부록 B2.1] 끊긴 역 — 기획 낱말 「상태가 ERROR 이고 ERROR 인 자식이 없는 역」(직접 자식).
  //   A(ERROR) → B(OK) → C(ERROR) 이면 A · C 둘 다 끊긴 역(설계 검토 판정 거리 · 부록 B 미결 ①).
  const hasErrorChild = new Set<string>();
  for (const s of spans) {
    if (s.status === 'ERROR' && s.parentSpanId !== null && knownIds.has(s.parentSpanId)) {
      hasErrorChild.add(s.parentSpanId);
    }
  }
  const brokenIds = new Set(
    spans.filter((s) => s.status === 'ERROR' && !hasErrorChild.has(s.spanId)).map((s) => s.spanId),
  );

  // [R34 · DD-R34-23] 오류 경로 — 자신이 ERROR 이거나 자손에 ERROR 가 있는 역. ERROR 역마다 부모 사슬을 한 번 거슬러 표시한다.
  //   이미 표시된 역에서 멈추므로 span 수에 비례(한 번) · 사슬이 고리를 이뤄도 끝난다 · 떠돌이 부모(spans 밖)에서 멈춘다.
  const parentOf = new Map(spans.map((s) => [s.spanId, s.parentSpanId] as const));
  const onErrorPath = new Set<string>();
  for (const s of spans) {
    if (s.status !== 'ERROR') continue;
    let cur: string | null = s.spanId;
    while (cur !== null && knownIds.has(cur) && !onErrorPath.has(cur)) {
      onErrorPath.add(cur);
      cur = parentOf.get(cur) ?? null;
    }
  }

  const boxes = new Map(spans.map((s) => [s.spanId, nodeBox(s, brokenIds.has(s.spanId))] as const));
  spans.forEach((s) => {
    const b = boxes.get(s.spanId)!;
    g.setNode(s.spanId, { width: b.width, height: b.height });
  });

  // edge 생성: parentSpanId가 null 아니고, parent가 spans 안에 존재할 때만.
  spans.forEach((s) => {
    if (s.parentSpanId !== null && knownIds.has(s.parentSpanId)) {
      g.setEdge(s.parentSpanId, s.spanId);
    }
  });

  dagre.layout(g);

  const nodes: SpanFlowNode[] = spans.map((s) => {
    const pos = g.node(s.spanId);
    const b = boxes.get(s.spanId)!;
    return {
      id: s.spanId,
      type: 'span',
      position: { x: pos.x - b.width / 2, y: pos.y - b.height / 2 },
      data: { span: s, broken: brokenIds.has(s.spanId) },
    };
  });

  const childSpans = spans.filter(
    (s) => s.parentSpanId !== null && knownIds.has(s.parentSpanId),
  );

  // 사용자 명시: 부모가 자식 2개 이상으로 "분기"할 때만 한 line 양방향 (시각 단순화).
  // 단일 자식 경로는 두 line (forward 위 + reverse 아래) 그대로 — 호출/응답 흐름 분리 강조.
  //
  // parent당 자식 수 카운트.
  const childCountByParent = new Map<string, number>();
  for (const s of childSpans) {
    const pid = s.parentSpanId as string;
    childCountByParent.set(pid, (childCountByParent.get(pid) ?? 0) + 1);
  }

  const edges: SpanFlowEdge[] = [];
  for (const s of childSpans) {
    // 선 색은 그 선이 닿는 자식 s 로 가른다 — 가는 선과 돌아오는 선이 같은 색(AC-R34-04-7).
    const stroke = onErrorPath.has(s.spanId) ? EDGE_STROKE_ERROR : EDGE_STROKE_INK;
    const marker = { type: MarkerType.ArrowClosed, color: stroke, width: MARKER_SIZE, height: MARKER_SIZE };
    // 응답 선 · 양방향 화살촉 판정 — 지금 조건 그대로(BL-R34-07 · DG-R34-6 · 색 판정과 섞지 않는다).
    const isError = s.status === 'ERROR';
    const parentId = s.parentSpanId as string;
    const isBranching = (childCountByParent.get(parentId) ?? 0) >= 2;

    if (isBranching) {
      // 분기: 한 line + 양쪽 화살촉 (ERROR면 markerStart 생략 → 한 방향).
      // 분기 edge들은 부모 옆 좁은 구간에 겹쳐 그려져 hover시 한 edge만 잡히는 한계가 있음.
      // siblingSpanIds + siblingLabels로 같은 부모의 모든 자식 정보를 edge data에 넣어,
      // SpanEdge가 hover시 모든 sibling payload를 같이 fetch + popup에 자식별 섹션으로 표시.
      const siblings = childSpans.filter((c) => c.parentSpanId === parentId);
      const siblingSpanIds = siblings.map((c) => c.spanId);
      const siblingLabels = siblings.map((c) => c.operationName);
      edges.push({
        id: `${parentId}-${s.spanId}`,
        source: parentId,
        target: s.spanId,
        sourceHandle: 'out',
        targetHandle: 'in',
        type: 'span-edge',
        data: { spanId: s.spanId, traceId, siblingSpanIds, siblingLabels },
        style: { stroke, strokeWidth: EDGE_STROKE_WIDTH },
        markerEnd: marker,
        ...(isError ? {} : { markerStart: marker }),
      });
    } else {
      // 단일 경로: 두 line — forward + reverse.
      //
      // 순서 주의: reverse 먼저 push, forward 나중 push.
      // React Flow는 edges 배열 순서대로 SVG에 렌더 → 나중 edge가 위에 그려짐.
      // forward가 위 layer에 있어야 사용자 직관(위 line이 forward) 과 hover 우선순위 일치.
      if (!isError) {
        // ERROR가 아니어도 payload_out 실제 존재 여부는 layout 시점에 미상 — 옵션 B(서버 메타) 적용 전에는
        // 일단 정상 status면 reverse line 표시. ERROR만 reverse 생략.
        edges.push({
          id: `${s.spanId}-${parentId}-rev`,
          source: s.spanId,
          target: parentId,
          sourceHandle: 'out-rev',
          targetHandle: 'in-rev',
          type: 'span-edge',
          data: { spanId: s.spanId, traceId, direction: 'out' },
          style: { stroke, strokeWidth: EDGE_STROKE_WIDTH },
          markerEnd: marker,
        });
      }
      edges.push({
        id: `${parentId}-${s.spanId}`,
        source: parentId,
        target: s.spanId,
        sourceHandle: 'out',
        targetHandle: 'in',
        type: 'span-edge',
        data: { spanId: s.spanId, traceId, direction: 'in' },
        style: { stroke, strokeWidth: EDGE_STROKE_WIDTH },
        markerEnd: marker,
      });
    }
  }

  return { nodes, edges };
}

/** 시험용 값 묶음 · 바꾸면 layout.test.ts 함께. */
export const __LAYOUT_PARAMS__ = {
  NODE_H,
  NODE_MIN_W,
  NODE_MAX_W,
  NODESEP,
  RANKSEP,
  EDGE_STROKE_INK,
  EDGE_STROKE_ERROR,
  EDGE_STROKE_WIDTH,
} as const;
