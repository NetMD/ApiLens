// [Phase AB / R31] TC-R31-73~81 — SpanNode 렌더 시험(설계 부록 A2-5 · 한 행 = it 하나 · it.each 안 씀 · happy-dom 기본 환경).
//
// 외부 호출(CLIENT) 노드의 위 라벨 · 아래 줄 · 마우스 올림 글 · 색 · 반지름 · 오류 테를 고정한다.
// ReactFlowProvider 로 감싸 Handle 이 store 를 찾게 한다(노드 번호 문맥이 없어 생기는 경고는 개발 모드에서만 찍힌다).
//
// R-1 inline 대체(PM 호출 계약 10 · 비협상 GA-R31-12 · 출처 UD-R31-6) lock-in:
//   TC-R31-73 · 75 · 76 = 기획 [보충] AC-R31-25 · AC-R31-27 · [보충] AC-R31-28 의 글자 쪽.
//   원문 인용 = SpanNode.tsx secondaryLabel 의 CLIENT 갈래 주석.
// ★이 파일은 글자 폭(px)을 재지 않는다 — happy-dom 은 글자 폭을 계산하지 않는다. 글자 넘침 · 겹침은 실브라우저 스모크 몫.
// [R34 · DT-R34-7 · 부록 B 시험 표 ①] 역이 SVG 원에서 HTML 알약 단추로 바뀌어 찾는 식만 바꿨다 — 위 줄 = `button span.block` ·
//   아래 줄 = `p` · 색 = 단추 토큰 클래스. 역 폭은 글자 칸 수 식(nodeBox.ts)이라 그 식의 경계를 이 파일 끝에서 잰다.
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { ReactFlowProvider } from '@xyflow/react';
import type { NodeProps } from '@xyflow/react';
import type { SpanDetail, TraceStatus } from '../../../types/api';
import { SERVER_ADDRESS_KEY, SERVER_PORT_KEY } from '../../../lib/spanLabels';
import { SpanNode } from '../SpanNode';
import { NODE_MAX_W, NODE_MIN_W, cellCount, nodeBox, pillWidth } from '../nodeBox';
import type { SpanFlowNode } from '../types';

const CLIENT_NAME = 'HTTP POST 192.0.2.39:1234/v1/chat/completions';

function clientSpan(overrides: Partial<SpanDetail> = {}): SpanDetail {
  return {
    spanId: 'c1',
    parentSpanId: 's1',
    serviceName: 'my-api',
    operationName: CLIENT_NAME,
    spanKind: 'CLIENT',
    startTime: 0,
    endTime: 500,
    status: 'OK',
    attributes: {
      'http.method': 'POST',
      'http.url': 'http://192.0.2.39:1234/v1/chat/completions',
      [SERVER_ADDRESS_KEY]: '192.0.2.39',
      [SERVER_PORT_KEY]: 1234,
      'http.status_code': 200,
    },
    ...overrides,
  };
}

function plainSpan(
  spanKind: SpanDetail['spanKind'],
  operationName: string,
  attributes: Record<string, unknown>,
  status: TraceStatus = 'OK',
): SpanDetail {
  return {
    spanId: `${spanKind}-1`,
    parentSpanId: null,
    serviceName: 'my-api',
    operationName,
    spanKind,
    startTime: 0,
    endTime: 500,
    status,
    attributes,
  };
}

function renderNode(span: SpanDetail, broken = false, selected = false): HTMLElement {
  // 시험은 tsc 대상 밖이지만 NodeProps 꼴을 맞춰 둔다 — SpanNode 가 읽는 것은 data · selected 뿐.
  const props = {
    id: span.spanId,
    type: 'span',
    data: { span, broken },
    selected,
    dragging: false,
    zIndex: 0,
    isConnectable: false,
    positionAbsoluteX: 0,
    positionAbsoluteY: 0,
    selectable: true,
    deletable: false,
    draggable: false,
  } as unknown as NodeProps<SpanFlowNode>;
  const { container } = render(
    <ReactFlowProvider>
      <SpanNode {...props} />
    </ReactFlowProvider>,
  );
  return container;
}

/** 역 이름 줄(알약 단추 안 두 줄) 글자. */
function upperLines(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('button span.block')).map((t) => t.textContent ?? '');
}

/** 역 아래 줄 요소들. */
function lowerTexts(container: HTMLElement): Element[] {
  return Array.from(container.querySelectorAll('p'));
}

/** 알약 단추(역 하나에 하나). */
function pill(container: HTMLElement): HTMLButtonElement {
  const buttons = container.querySelectorAll('button');
  expect(buttons).toHaveLength(1);
  return buttons[0]!;
}

describe('SpanNode — 외부 호출(CLIENT) 노드 [R31]', () => {
  it('TC-R31-73 CLIENT 아래 줄 = <text> 하나 · <tspan> 0 · 글자 「POST 192.0.2.39:1234/v1/chat/c…」 (AC-R31-25 · 29)', () => {
    const container = renderNode(clientSpan());
    const lower = lowerTexts(container);
    // 전제 단언 — 아래 줄 <text> 가 실제로 있고 글자가 비지 않아야 아래 「<tspan> 0」 이 뜻을 가진다.
    expect(lower).toHaveLength(1);
    expect((lower[0]!.textContent ?? '').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('tspan')).toHaveLength(0);
    // AC-R31-25 예시(`POST 192.0.2.39:1234/v1/chat/completions`)는 줄이기 전 글자다 — 노드는 31 글자로 끝 자른 꼴(DV-U-R31-1).
    expect(lower[0]!.textContent).toBe('POST 192.0.2.39:1234/v1/chat/c…');
  });

  it('TC-R31-74 CLIENT 위 라벨 = 두 줄(「HTTP POST」 / 호스트로 시작) · 줄마다 ≤ 28 (AC-R31-26 · 31)', () => {
    const lines = upperLines(renderNode(clientSpan()));
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe('HTTP POST');
    expect(lines[1]!.startsWith('192.0.2.39:1234')).toBe(true);
    for (const line of lines) {
      expect(line.length).toBeLessThanOrEqual(28);
      expect(line).not.toContain('39:1234#');
    }
  });

  it('TC-R31-75 바깥 틀 title = operation 이름 원문 (줄이지 않은 전체 · AC-R31-27)', () => {
    const container = renderNode(clientSpan());
    const titled = container.querySelector('div[title]');
    expect(titled).not.toBeNull();
    expect(titled!.getAttribute('title')).toBe(CLIENT_NAME);
  });

  it('TC-R31-76 BV-R31-01 긴 경로 CLIENT → 아래 줄 ≤ 31 글자 · 끝 「…」 (AC-R31-28)', () => {
    const path = '/' + 'a'.repeat(199);
    const container = renderNode(
      clientSpan({
        operationName: `HTTP POST 192.0.2.39:1234${path}`,
        attributes: {
          'http.method': 'POST',
          'http.url': `http://192.0.2.39:1234${path}`,
          [SERVER_ADDRESS_KEY]: '192.0.2.39',
          [SERVER_PORT_KEY]: 1234,
        },
      }),
    );
    const lower = lowerTexts(container);
    expect(lower).toHaveLength(1);
    const text = lower[0]!.textContent ?? '';
    expect(text.length).toBeGreaterThan(0);
    expect(text.length).toBeLessThanOrEqual(31);
    expect(text.endsWith('…')).toBe(true);
    // 위 라벨도 줄마다 28 이하 · 두 줄 이하.
    const lines = upperLines(container);
    expect(lines.length).toBeLessThanOrEqual(2);
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(28);
  });

  it('TC-R31-77 CLIENT 역 테두리 = 외부 호출 색 (AC-R31-42)', () => {
    expect(pill(renderNode(clientSpan())).classList.contains('border-span-external')).toBe(true);
  });

  it('TC-R31-78 걸린 시간만 다른 역(1ms · 60,000ms)의 단추 폭이 같다 (길이 강조 0 · AC-R31-61 · AC-R34-04-2)', () => {
    // CLAUDE.md 「UI 디자인 철학」 인용: 「node duration은 시각적으로 강조 안 함」.
    const short = pill(renderNode(clientSpan({ endTime: 1 }))).style.width;
    const long = pill(renderNode(clientSpan({ endTime: 60_000 }))).style.width;
    expect(short).not.toBe('');
    expect(short).toBe(long);
  });

  it('TC-R31-79 끊긴 ERROR CLIENT 역에 오류 테 · 오류 상자 (AC-R31-62 노드 · AC-R34-04-9)', () => {
    const container = renderNode(clientSpan({ status: 'ERROR' }), true);
    expect(pill(container).classList.contains('border-status-error')).toBe(true);
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('TC-R31-80 SERVER · INTERNAL · DB 노드의 위 라벨 · 아래 줄 · title 글자는 고친 전 출력 그대로 (AC-R31-68)', () => {
    const server = renderNode(
      plainSpan('SERVER', 'com.example.OrderController#create', {
        'http.method': 'POST',
        'http.route': '/api/orders',
      }),
    );
    expect(upperLines(server)).toEqual(['OrderController', '#create']);
    expect(lowerTexts(server).map((t) => t.textContent)).toEqual(['POST /api/orders']);
    expect(server.querySelector('div[title]')!.getAttribute('title')).toBe('com.example.OrderController#create');

    const internal = renderNode(plainSpan('INTERNAL', 'com.example.OrderService#place', {}));
    expect(upperLines(internal)).toEqual(['OrderService', '#place']);
    expect(lowerTexts(internal)).toHaveLength(0);
    expect(internal.querySelector('div[title]')!.getAttribute('title')).toBe('com.example.OrderService#place');

    const db = renderNode(
      plainSpan('DB', 'jdbc.execute', {
        'db.statement': '/* OrderMapper.insert */ INSERT INTO orders VALUES (?)',
      }),
    );
    expect(upperLines(db)).toEqual(['jdbc.execute']);
    expect(lowerTexts(db).map((t) => t.textContent)).toEqual(['SQL INSERT']);
    expect(db.querySelector('div[title]')!.getAttribute('title')).toBe('jdbc.execute');
  });

  it('TC-R31-81 속성 없는 CLIENT(옛 · 다른 도구 자료) → 아래 줄 없음 · 위 라벨 ≤ 2줄 · 「undefined」 글자 0 (AC-R31-67 화면 쪽)', () => {
    const container = renderNode(clientSpan({ attributes: {} }));
    expect(lowerTexts(container)).toHaveLength(0);
    const lines = upperLines(container);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.length).toBeLessThanOrEqual(2);
    expect(container.textContent ?? '').not.toContain('undefined');
  });
});

// ── [R34 · DT-R34-7] 역 폭 식 · 알약 단추 · 끊긴 역 상자 ─────────────────────────────────────────────
// 폭 = clamp(160, ceil(가장 긴 줄의 칸 수 × 7.5) + 48, 264) · 칸 수 = ASCII 1 · 그 밖 2(DD-R34-21 · 부록 B 경계 입력 표).
describe('SpanNode — 알약 단추 · 폭 식 [R34]', () => {
  const named = (operationName: string, spanKind: SpanDetail['spanKind'] = 'INTERNAL'): SpanDetail =>
    plainSpan(spanKind, operationName, {});

  it.each([
    ['jdbc.execute (12칸 → 하한)', named('jdbc.execute', 'DB'), 160],
    ['14칸', named('a'.repeat(14)), 160],
    ['15칸', named('a'.repeat(15)), 161],
    ['28칸', named('a'.repeat(28)), 258],
    ['29칸 (→ 상한)', named('a'.repeat(29)), 264],
    ['76자 FQCN', named('com.example.' + 'a'.repeat(64)), 264],
    ['한글 8자 (16칸)', named('주문을처리합니다'), 168],
    ['CLIENT 둘째 줄 27 + 「…」 2', clientSpan(), 264],
  ] as const)('pillWidth — %s', (_name, span, expected) => {
    expect(pillWidth(span)).toBe(expected);
  });

  it('cellCount — ASCII 1 · 한글 · 줄임표 2', () => {
    expect(cellCount('ab')).toBe(2);
    expect(cellCount('가나')).toBe(4);
    expect(cellCount('…')).toBe(2);
  });

  it('nodeBox — 끊긴 역 덩이 = max(역 폭, 320) × 254 (160 · 264 폭 이름 모두)', () => {
    for (const s of [named('jdbc.execute', 'DB'), named('a'.repeat(40))]) {
      expect(nodeBox(s, true)).toMatchObject({ width: 320, height: 254 });
      expect(nodeBox(s, false).height).toBe(60);
    }
    expect(NODE_MIN_W).toBe(160);
    expect(NODE_MAX_W).toBe(264);
  });

  it('labelsThePillButtonWithTheFullNameAndReportsSelection — aria-label 원문 · aria-pressed · 누름 처리기 0 (AC-R34-04-1 · 4)', () => {
    const unselected = pill(renderNode(clientSpan()));
    expect(unselected.getAttribute('aria-label')).toBe(CLIENT_NAME);
    expect(unselected.getAttribute('aria-pressed')).toBe('false');
    expect(unselected.getAttribute('type')).toBe('button');
    expect(pill(renderNode(clientSpan(), false, true)).getAttribute('aria-pressed')).toBe('true');
    // 긴 이름 줄은 CSS 한 줄 줄임(글자 반쪽 0 · AC-R34-04-21).
    for (const line of renderNode(named('x'.repeat(80))).querySelectorAll('button span.block')) {
      expect(line.classList.contains('truncate')).toBe(true);
    }
  });

  it('showsTheStackTraceImmediatelyInTheBrokenBox — 꼬리말 · 메시지 · stack 이 누르지 않아도 보임 · 상자는 이름 붙은 region (AC-R34-04-9 · 11 · 12)', () => {
    const stack = 'java.sql.SQLException: boom\n\tat com.example.OrderMapper.insert(OrderMapper.java:12)';
    const container = renderNode(
      plainSpan('DB', 'jdbc.execute', { 'exception.message': 'boom', 'exception.stacktrace': stack }, 'ERROR'),
      true,
    );
    const alert = container.querySelector('[role="alert"]')!;
    expect(alert).not.toBeNull();
    expect(alert.classList.contains('nowheel')).toBe(true);
    expect(alert.classList.contains('nopan')).toBe(true);
    const region = alert.querySelector('[role="region"]')!;
    const labelId = region.getAttribute('aria-labelledby')!;
    expect(container.querySelector(`[id="${labelId}"]`)!.textContent).toBe('ERROR — DB 에서 끊김');
    expect(region.querySelector('pre')!.textContent).toBe(stack);
    // 끊기지 않은 역에는 상자가 없다.
    expect(renderNode(plainSpan('DB', 'jdbc.execute', {}, 'ERROR')).querySelector('[role="alert"]')).toBeNull();
  });

  it.each([
    ['CLIENT', 'ERROR — 외부 호출에서 끊김'],
    ['UI_EVENT', 'ERROR — 브라우저에서 끊김'],
    ['SERVER', 'ERROR — 서비스 안에서 끊김'],
    ['INTERNAL', 'ERROR — 서비스 안에서 끊김'],
  ] as const)('brokenTail — %s → %s (UC-R34-18~21)', (kind, tail) => {
    const container = renderNode(plainSpan(kind, 'x', {}, 'ERROR'), true);
    expect(container.querySelector('[role="region"]')!.textContent).toContain(tail);
  });
});
