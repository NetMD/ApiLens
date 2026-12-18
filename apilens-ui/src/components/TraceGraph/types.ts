// TraceGraph 타입 — React Flow Node/Edge generic을 좁힌다.
import type { Edge, Node } from '@xyflow/react';
import type { SpanDetail } from '../../types/api';

/**
 * 커스텀 SpanNode가 받는 데이터.
 *
 * NOTE: @xyflow/react v12에서 Node<T>의 T는 `Record<string, unknown>` 제약.
 *       extends Record<string, unknown>로 만족시킨다.
 *       선택 상태는 React Flow가 props.selected로 별도 전달하므로 data에 두지 않는다.
 */
export interface SpanNodeData extends Record<string, unknown> {
  span: SpanDetail;
  /**
   * [R34 · 부록 B2.1] 끊긴 역 = 상태가 ERROR 이고 ERROR 인 **직접 자식**이 없는 역(layout.ts 가 판정).
   *   참이면 알약 아래 오류 상자를 펼치고 배치 덩이가 커진다(nodeBox.ts).
   */
  broken: boolean;
}

export type SpanFlowNode = Node<SpanNodeData, 'span'>;
export type SpanFlowEdge = Edge;

export interface LayoutResult {
  nodes: SpanFlowNode[];
  edges: SpanFlowEdge[];
}
