// computeLayout 회귀 가드 (NFR-04 강제).
//
// 검증 항목 (v0.1.1 분기/단일 경로 분기 처리):
//   1. 단일 경로 자식 → 두 edge (forward + reverse), direction 'in'/'out' 박힘
//   2. 분기 자식 (parent 자식 2개 이상) → 한 edge per child, markerStart + markerEnd 양방향
//   3. ERROR 자식 → reverse 생략 (단일 경로) / markerStart 생략 (분기)
//   4. 빈 배열, 1 span, orphan 케이스
//   5. [R34 · DT-R34-8] 오류 경로 색(경로 위 정상 중간 역의 선 = 오류 색 · 그 역의 응답 선은 남음) · 끊긴 역 판정과 덩이 높이 ·
//      가변 폭 역이 한 열에 있어도 세로 겹침 0
import { describe, expect, it } from 'vitest';
import type { SpanDetail, SpanKind, TraceStatus } from '../../../types/api';
import { STATUS_HEX } from '../../../lib/colors';
import { __LAYOUT_PARAMS__, computeLayout } from '../layout';
import { BROKEN_BLOCK_H, nodeBox } from '../nodeBox';

function span(
  spanId: string,
  parentSpanId: string | null,
  spanKind: SpanKind = 'INTERNAL',
  status: TraceStatus = 'OK',
): SpanDetail {
  return {
    spanId,
    parentSpanId,
    serviceName: 'test',
    operationName: spanId,
    spanKind,
    startTime: 0,
    endTime: 100,
    status,
    attributes: {},
  };
}

describe('computeLayout', () => {
  it('A는 자식 2(B/D) 분기 → 한 edge(양방향), B는 단일 자식 C → 두 edge(forward+reverse)', () => {
    const spans = [
      span('A', null, 'SERVER'),         // 자식 2개 (B, D) → 분기
      span('B', 'A', 'INTERNAL'),         // A의 자식 (분기) + 자기 자식 C 1개 → 단일
      span('C', 'B', 'DB'),               // B의 단일 자식
      span('D', 'A', 'CLIENT'),           // A의 자식 (분기)
    ];
    const r = computeLayout(spans, 'trace-xyz');

    expect(r.nodes).toHaveLength(4);
    // A→B (분기): edge 1개 양방향
    // A→D (분기): edge 1개 양방향
    // B→C (단일): forward + reverse = edge 2개
    // 총 4개 edge.
    expect(r.edges).toHaveLength(4);

    const aToB = r.edges.find((e) => e.id === 'A-B');
    const aToD = r.edges.find((e) => e.id === 'A-D');
    const bToCForward = r.edges.find((e) => e.id === 'B-C');
    const bToCReverse = r.edges.find((e) => e.id === 'C-B-rev');

    // 분기 케이스: markerStart + markerEnd 둘 다, data.direction 없음
    [aToB, aToD].forEach((e) => {
      expect(e).toBeDefined();
      expect(e!.markerStart).toBeDefined();
      expect(e!.markerEnd).toBeDefined();
      const ed = e!.data as { direction?: string };
      expect(ed.direction).toBeUndefined();
    });

    // 단일 경로: forward + reverse 두 edge, 각자 direction 박힘
    expect(bToCForward).toBeDefined();
    expect(bToCForward!.markerEnd).toBeDefined();
    expect((bToCForward!.data as { direction?: string }).direction).toBe('in');

    expect(bToCReverse).toBeDefined();
    expect(bToCReverse!.markerEnd).toBeDefined();
    expect((bToCReverse!.data as { direction?: string }).direction).toBe('out');

    // 모든 노드에 유한 좌표 존재
    r.nodes.forEach((n) => {
      expect(Number.isFinite(n.position.x)).toBe(true);
      expect(Number.isFinite(n.position.y)).toBe(true);
    });

    // root(A)가 leftmost — rankdir 'LR' 검증
    const a = r.nodes.find((n) => n.id === 'A');
    const c = r.nodes.find((n) => n.id === 'C');
    expect(a).toBeDefined();
    expect(c).toBeDefined();
    expect(a!.position.x).toBeLessThan(c!.position.x);
  });

  it('빈 배열 → 빈 result', () => {
    expect(computeLayout([])).toEqual({ nodes: [], edges: [] });
  });

  it('1 span (root만) → 1 node + 0 edges', () => {
    const r = computeLayout([span('A', null, 'SERVER')]);
    expect(r.nodes).toHaveLength(1);
    expect(r.edges).toHaveLength(0);
  });

  it('orphan span (parent가 spans 안에 없음) → 다중 root, 엣지 미생성', () => {
    const spans = [
      span('A', null, 'SERVER'),
      span('B', 'GHOST', 'DB'), // GHOST는 spans 밖
    ];
    const r = computeLayout(spans);
    expect(r.nodes).toHaveLength(2);
    expect(r.edges).toHaveLength(0);
  });

  it('ERROR 자식 (단일 경로) → forward edge 1개만, stroke 오류 색', () => {
    // ERROR span은 응답이 없으므로(throw) reverse line 자체 미생성 (단일 경로 케이스).
    const spans = [
      span('A', null, 'SERVER'),
      span('B', 'A', 'DB', 'ERROR'),
    ];
    const r = computeLayout(spans);
    expect(r.edges).toHaveLength(1); // forward만, reverse 없음
    const e = r.edges[0]!;
    const stroke = (e.style as { stroke: string }).stroke;
    expect(stroke).toBe(__LAYOUT_PARAMS__.EDGE_STROKE_ERROR);
    expect(stroke).toBe(STATUS_HEX.error);
    expect(e.markerEnd).toBeDefined();
    expect((e.markerEnd as { color: string }).color).toBe(STATUS_HEX.error);
    // 단일 경로 forward는 markerStart 없음 (reverse가 별도 edge로 표시됐어야 했지만 ERROR라 생략).
    expect(e.markerStart).toBeUndefined();
    expect((e.data as { direction?: string }).direction).toBe('in');
  });

  it('ERROR 자식 (분기 케이스) → 한 edge 양방향이지만 markerStart 생략', () => {
    const spans = [
      span('A', null, 'SERVER'),
      span('B', 'A', 'DB', 'ERROR'),     // 분기 자식 1
      span('C', 'A', 'INTERNAL'),         // 분기 자식 2
    ];
    const r = computeLayout(spans);
    expect(r.edges).toHaveLength(2); // 둘 다 분기, 각 1개 edge
    const errEdge = r.edges.find((e) => e.id === 'A-B')!;
    expect(errEdge.markerEnd).toBeDefined();
    expect(errEdge.markerStart).toBeUndefined(); // ERROR라 reverse 화살촉 생략
    const okEdge = r.edges.find((e) => e.id === 'A-C')!;
    expect(okEdge.markerStart).toBeDefined(); // OK는 양방향
    expect(okEdge.markerEnd).toBeDefined();
  });

  // v0.1.1: 부모 → 다중 자식 분기 시 곡선이 부모 옆 좁은 영역에 뭉치는 문제 해소를 위해
  // NODESEP 50→70, RANKSEP 80→150 으로 상향 (사용자 명시 "한 점에 뭉침" 회귀 가드).
  it('__LAYOUT_PARAMS__ 고정 값: NODE_MIN_W=160, NODE_MAX_W=264, NODE_H=60, NODESEP=70, RANKSEP=150', () => {
    expect(__LAYOUT_PARAMS__.NODE_MIN_W).toBe(160);
    expect(__LAYOUT_PARAMS__.NODE_MAX_W).toBe(264);
    expect(__LAYOUT_PARAMS__.NODE_H).toBe(60);
    expect(__LAYOUT_PARAMS__.NODESEP).toBe(70);
    expect(__LAYOUT_PARAMS__.RANKSEP).toBe(150);
  });

  // [Phase AB / R31] TC-R31-88 · 89 — 외부 호출(CLIENT) 노드 자리(AC-R31-59 · 60 · 사용자 명시 비협상 결정 UD-R31-6
  //   「노드 그래프 끝 외부 노드(수평 흐름 …)」). layout.ts 는 이 라운드 무접촉(G-R31-16) — 지금 배치를 고정하는 시험만 더한다.
  it('TC-R31-88 SERVER → INTERNAL → {CLIENT, INTERNAL → DB} 에서 CLIENT 는 부모보다 오른쪽 · 그 호출 가지의 끝 (AC-R31-59)', () => {
    const spans = [
      span('S', null, 'SERVER'),
      span('I', 'S', 'INTERNAL'),
      span('C', 'I', 'CLIENT'),
      span('J', 'I', 'INTERNAL'),
      span('D', 'J', 'DB'),
    ];
    const r = computeLayout(spans);
    const x = (id: string): number => r.nodes.find((n) => n.id === id)!.position.x;
    // 수평 흐름 — 왼쪽 = 시작점.
    expect(x('S')).toBeLessThan(x('I'));
    // 외부 노드는 부모 오른쪽 열(자기 가지의 끝 · 자식 없음).
    expect(x('C')).toBeGreaterThan(x('I'));
    expect(r.edges.some((e) => e.source === 'C')).toBe(false);
    // 열 = 깊이라 더 깊은 DB 가 CLIENT 보다 오른쪽인 것이 정상이다(CLIENT.x < DB.x) — 「화면 전체 오른쪽 끝」 이 아니다.
    expect(x('C')).toBeLessThan(x('D'));
  });

  it('TC-R31-89 단독 흐름(CLIENT 하나) → 노드 1 · 엣지 0 (AC-R31-60 · 배치 무변경 고정 — 이 라운드 기능 증명 아님)', () => {
    const r = computeLayout([span('C', null, 'CLIENT')]);
    expect(r.nodes).toHaveLength(1);
    expect(r.edges).toHaveLength(0);
    expect(r.nodes[0]!.id).toBe('C');
  });

  // ── [R34 · DT-R34-8 · AC-R34-04-6 · 7 · 11] 오류 경로 · 끊긴 역 · 가변 폭 ─────────────────────────────
  // CLAUDE.md 「UI 디자인 철학」 인용: 「에러 시 stack trace 즉시 표시 — 노드가 빨갛게 멈추고 옆에 에러 박스」 ·
  //   「수평 시간 흐름」. 선 색 = 오류 경로 · 응답 선 판정 = 자식 자신이 ERROR(두 변수 · DG-R34-6).
  const edge = (r: ReturnType<typeof computeLayout>, id: string) => r.edges.find((e) => e.id === id);
  const strokeOf = (r: ReturnType<typeof computeLayout>, id: string): string =>
    (edge(r, id)!.style as { stroke: string }).stroke;
  const brokenOf = (r: ReturnType<typeof computeLayout>): string[] =>
    r.nodes.filter((n) => n.data.broken).map((n) => n.id).sort();

  it('paintsTheWholePathToTheBrokenSpanInErrorColorAndKeepsTheReturnLineOfAHealthyMiddleSpan — A → B → C(ERROR)', () => {
    const r = computeLayout([span('A', null, 'SERVER'), span('B', 'A'), span('C', 'B', 'DB', 'ERROR')]);
    expect(strokeOf(r, 'A-B')).toBe(STATUS_HEX.error);
    expect(strokeOf(r, 'B-C')).toBe(STATUS_HEX.error);
    // 경로 위 정상 중간 역 B 의 응답 선은 남는다 · 끊긴 C 의 응답 선은 없다.
    expect(edge(r, 'B-A-rev')).toBeDefined();
    expect(edge(r, 'C-B-rev')).toBeUndefined();
    expect(brokenOf(r)).toEqual(['C']);
    for (const e of r.edges) expect((e.style as { strokeWidth: number }).strokeWidth).toBe(__LAYOUT_PARAMS__.EDGE_STROKE_WIDTH);
  });

  it('usesInkColorOffTheErrorPath — A → {B(ERROR), D} 갈림', () => {
    const r = computeLayout([span('A', null, 'SERVER'), span('B', 'A', 'DB', 'ERROR'), span('D', 'A')]);
    expect(strokeOf(r, 'A-B')).toBe(STATUS_HEX.error);
    expect(edge(r, 'A-B')!.markerStart).toBeUndefined();
    expect(strokeOf(r, 'A-D')).toBe(__LAYOUT_PARAMS__.EDGE_STROKE_INK);
    expect(edge(r, 'A-D')!.markerStart).toBeDefined();
  });

  it.each([
    ['A(ERROR) 하나', [span('A', null, 'SERVER', 'ERROR')], ['A']],
    ['A → B(ERROR) · A → C(ERROR)', [span('A', null), span('B', 'A', 'DB', 'ERROR'), span('C', 'A', 'CLIENT', 'ERROR')], ['B', 'C']],
    // 직접 자식 정의 — A 의 직접 자식 B 는 OK 라 A 도 끊긴 역(부록 B 미결 ① · 설계 검토 판정 거리).
    ['A(ERROR) → B(OK) → C(ERROR)', [span('A', null, 'SERVER', 'ERROR'), span('B', 'A'), span('C', 'B', 'DB', 'ERROR')], ['A', 'C']],
    ['떠돌이 B(부모 GHOST · ERROR)', [span('A', null), span('B', 'GHOST', 'DB', 'ERROR')], ['B']],
  ] as const)('marksBrokenSpansWithTheFixedBlockHeight — %s', (_name, spans, expected) => {
    const r = computeLayout(spans);
    expect(brokenOf(r)).toEqual([...expected]);
    for (const n of r.nodes) {
      const b = nodeBox(n.data.span, n.data.broken);
      expect(b.height).toBe(n.data.broken ? BROKEN_BLOCK_H : __LAYOUT_PARAMS__.NODE_H);
    }
    expect(BROKEN_BLOCK_H).toBe(254);
    if (spans.length === 3 && spans[0]!.status === 'ERROR') {
      // A(ERROR) → B(OK) → C(ERROR): 선 둘 모두 오류 색.
      expect(strokeOf(r, 'A-B')).toBe(STATUS_HEX.error);
      expect(strokeOf(r, 'B-C')).toBe(STATUS_HEX.error);
    }
  });

  it('keepsSpansOfMixedWidthsInOneColumnFromOverlapping — 폭 160 · 264 · 끊긴 320', () => {
    const spans = [
      span('root', null, 'SERVER'),
      span('s', 'root', 'DB'),
      { ...span('w', 'root'), operationName: 'x'.repeat(60) },
      span('e', 'root', 'CLIENT', 'ERROR'),
    ];
    const r = computeLayout(spans);
    const col = r.nodes
      .filter((n) => n.id !== 'root')
      .map((n) => {
        const b = nodeBox(n.data.span, n.data.broken);
        return { id: n.id, cx: n.position.x + b.width / 2, top: n.position.y, bottom: n.position.y + b.height, w: b.width };
      })
      .sort((a, b) => a.top - b.top);
    // 전제 — 세 폭이 실제로 다르고(160 · 264 · 320) 한 열(같은 가운데 x)에 섰다.
    expect(col.map((c) => c.w).sort((a, b) => a - b)).toEqual([160, 264, 320]);
    for (const c of col) expect(c.cx).toBeCloseTo(col[0]!.cx, 5);
    for (let i = 1; i < col.length; i++) expect(col[i]!.top).toBeGreaterThan(col[i - 1]!.bottom);
  });
});
