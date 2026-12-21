// Phase R12 (FR-B2/B3) — MaskingRulesSection 단위 테스트 (토글 낙관 모델 + 프리뷰 동봉).
//
// AC-B3-1 verbatim: "POST /v1/masking-rules/preview — 샘플 페이로드 + (저장 전 토글 상태가 반영된)
// 룰 세트 → 마스킹 결과 반환. 단위 테스트 (V-03)." (비협상 — 화면 룰 세트 동봉)
// AC-B4-3 verbatim: "default 룰 행에 삭제 버튼 비노출 (1차 방어 — UI) + API 4xx (2차 방어 — US-B2)."
//
// 검증 의무 (정방향 동사 명시 — EXT-003 lock-in 회귀 가드):
//   sendsScreenRuleStatesInPreviewRequest — 프리뷰 요청 본문에 저장 전 화면 토글 상태 동봉 (비협상)
//   rollsBackToggleOnMutationFailure — PATCH 실패 시 스위치 롤백 + 에러 토스트 (UX §5.1)
//   showsDeleteButtonOnlyOnCustomRuleRows — C-05 1차 방어 (default 행 삭제 버튼 DOM 부재)
//   showsDirtyNoticeWhileToggleUnconfirmed — T-23 dirty 구간 노출 (화면 ≠ 서버 확인 상태)
// 회귀 가드 (반대 방향 lock-in 차단): rejectsToggle / hidesPreview 같은 반대 방향 동사 0건
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MaskingRulesSection } from '../components/settings/MaskingRulesSection';
import { ToastProvider } from '../components/Toast';
import type { MaskingRule, PreviewRuleState } from '../types/api';

/** V1 시드 동형 픽스처 — default 1 + custom 1 (ruleId 는 설계 §5.3 예시 동형). */
const FIXTURE_RULES: MaskingRule[] = [
  {
    ruleId: 1,
    name: '주민번호',
    ruleType: 'regex',
    pattern: '\\d{6}-?\\d{7}',
    maskStrategy: 'partial',
    enabled: true,
    isDefault: true,
  },
  {
    ruleId: 5,
    name: 'my-api-key',
    ruleType: 'field_name',
    pattern: 'x-api-key',
    maskStrategy: 'full',
    enabled: true,
    isDefault: false,
  },
];

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

interface FetchLog {
  previewBodies: Array<{ sample: string | null; ruleStates: PreviewRuleState[] }>;
}

/**
 * URL/method 기반 fetch mock.
 * patchBehavior: 'hang' = 미해소 (저장 전 상태 검증용) / 'fail' = 500 (롤백 검증용) / 'ok' = 200.
 */
function mockApi(patchBehavior: 'hang' | 'fail' | 'ok'): FetchLog {
  const log: FetchLog = { previewBodies: [] };
  vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const method = init?.method ?? 'GET';

    if (url.includes('/v1/masking-rules/preview')) {
      log.previewBodies.push(
        JSON.parse(String(init?.body)) as { sample: string | null; ruleStates: PreviewRuleState[] },
      );
      return Promise.resolve(
        jsonResponse({ sample: '{"ssn":"880101-1234567"}', masked: '{"ssn":"880101-*******"}', contentType: 'application/json' }),
      );
    }
    if (method === 'PATCH' && url.includes('/v1/masking-rules/')) {
      if (patchBehavior === 'hang') {
        return new Promise<Response>(() => undefined); // 의도적 미해소 — 서버 확인 전 상태 고정
      }
      if (patchBehavior === 'fail') {
        return Promise.resolve(jsonResponse({ error: 'boom' }, 500));
      }
      const body = JSON.parse(String(init?.body)) as { enabled: boolean };
      const target = FIXTURE_RULES.find((r) => url.includes(`/v1/masking-rules/${r.ruleId}`));
      return Promise.resolve(jsonResponse({ ...(target ?? FIXTURE_RULES[0]), enabled: body.enabled }));
    }
    if (method === 'GET' && url.includes('/v1/masking-rules')) {
      return Promise.resolve(jsonResponse({ rules: FIXTURE_RULES }));
    }
    return Promise.resolve(jsonResponse({ error: 'unexpected call' }, 500));
  });
  return log;
}

function renderSection(): void {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MaskingRulesSection />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('MaskingRulesSection — [R12] 토글 낙관 모델 + 프리뷰 동봉', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sendsScreenRuleStatesInPreviewRequest — 프리뷰 요청 본문에 저장 전 화면 토글 상태 동봉 (AC-B3-1 비협상)', async () => {
    // PATCH 를 의도적으로 미해소 — 서버 persisted 상태가 바뀌기 전의 "화면 상태" 가 동봉됨을 증명.
    const log = mockApi('hang');
    renderSection();

    // 진입 즉시 1회 프리뷰 (기본 샘플 + 현재 룰 세트 — enabled 전부 true)
    await waitFor(() => expect(log.previewBodies.length).toBeGreaterThanOrEqual(1));
    expect(log.previewBodies[0]?.sample).toBe(null); // AC-B3-2 — null = 서버 내장 기본 샘플
    expect(log.previewBodies[0]?.ruleStates).toContainEqual({ ruleId: 1, enabled: true });

    // 토글 클릭 → 낙관 반전 → 디바운스(200ms) 후 프리뷰 재요청 — 화면 상태(false) 동봉
    fireEvent.click(screen.getByRole('switch', { name: '주민번호 활성화' }));
    await waitFor(() => {
      const last = log.previewBodies[log.previewBodies.length - 1];
      expect(last?.ruleStates).toContainEqual({ ruleId: 1, enabled: false });
    });
    // 전체 스냅샷 동봉 (부분 diff 아님 — 설계 §5.4): 미토글 룰도 포함
    const last = log.previewBodies[log.previewBodies.length - 1];
    expect(last?.ruleStates).toContainEqual({ ruleId: 5, enabled: true });
  });

  it('rollsBackToggleOnMutationFailure — PATCH 실패 시 스위치 롤백 + 에러 토스트 (UX §5.1 실패 분기)', async () => {
    mockApi('fail');
    renderSection();

    const ruleSwitch = await screen.findByRole('switch', { name: '주민번호 활성화' });
    expect(ruleSwitch).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(ruleSwitch);
    // 낙관 반전 즉답 (mutation 해소 전)
    expect(ruleSwitch).toHaveAttribute('aria-checked', 'false');

    // 실패 → 로컬 상태 롤백 (서버 확인 상태 true 로 복귀) + 발의 #1 토스트
    await waitFor(() => expect(ruleSwitch).toHaveAttribute('aria-checked', 'true'));
    expect(screen.getByText('변경 실패 — 잠시 후 다시 시도해 주세요')).toBeInTheDocument();
  });

  it('showsDeleteButtonOnlyOnCustomRuleRows — C-05 1차 방어: default 행 삭제 버튼 DOM 부재 (AC-B4-3 비협상)', async () => {
    mockApi('ok');
    renderSection();

    // custom 행 (my-api-key) 에만 삭제 버튼 렌더
    expect(await screen.findByRole('button', { name: 'my-api-key 삭제' })).toBeInTheDocument();
    // default 행 (주민번호) 은 disabled 가 아닌 렌더 자체 제거 — queryBy 로 DOM 부재 단언
    expect(screen.queryByRole('button', { name: '주민번호 삭제' })).toBe(null);
    // 단 default 룰도 토글은 노출 (C-03 — 비활성만 가능 = 토글 허용)
    expect(screen.getByRole('switch', { name: '주민번호 활성화' })).toBeInTheDocument();
  });

  it('showsDirtyNoticeWhileToggleUnconfirmed — T-23: 화면 ≠ 서버 확인 상태 구간에만 안내 노출', async () => {
    mockApi('hang'); // 서버 확인이 오지 않는 동안 = dirty 구간 지속
    renderSection();

    const ruleSwitch = await screen.findByRole('switch', { name: '주민번호 활성화' });
    // 토글 전 — dirty 아님 → T-23 비노출
    expect(screen.queryByText('저장 전 변경 사항이 프리뷰에 반영되고 있어요.')).toBe(null);

    fireEvent.click(ruleSwitch);
    // 토글 후 서버 미확인 구간 — T-23 노출
    expect(
      await screen.findByText('저장 전 변경 사항이 프리뷰에 반영되고 있어요.'),
    ).toBeInTheDocument();
  });
});

// ────────────────────────────────────────────────────────────────────────────
// [R35 · DD-R35-09 · DD-R35-10 · AC-R35-10-7~13 · AC-R35-10-18 · 19] 룰별 수 · 합계 · 강조 · 모양 A/B.
// AC-R35-10-12 verbatim 축: 실패 → 수 · 합계 비움 / AC-R35-10-11: 응답 전 넷째 칸 빈 자리.

/**
 * 스냅샷 SN-R30-07 본문 글자 그대로 — apilens-server/src/test/resources/snapshots/responses-3.4.1.json.
 * ★스냅샷과 함께 바꾼다(흉내 응답 ↔ 서버 계약 대조 · 시험 조각 ⑤).
 */
const SN_R30_07_BODY = {
  sample:
    '{"ssn":"880101-1234567","cardNumber":"1234-5678-9012-3456","password":"hunter2","token":"eyJhbGc"}',
  masked: '{"ssn":"880***********","cardNumber":"1234***************","password":"***","token":"***"}',
  contentType: 'application/json',
  maskedCount: 4,
  ruleHits: [
    { ruleId: 1, count: 1 },
    { ruleId: 2, count: 1 },
    { ruleId: 3, count: 1 },
    { ruleId: 4, count: 1 },
  ],
  maskedSpans: [
    { start: 7, end: 23 },
    { start: 37, end: 58 },
    { start: 70, end: 75 },
    { start: 84, end: 89 },
  ],
};

type PreviewReply = { body: unknown; status?: number } | 'defer';

interface CountsHarness {
  previewBodies: Array<{ sample: string | null; ruleStates: PreviewRuleState[] }>;
  /** 붙잡아 둔 프리뷰 응답 — 보낸 차례대로. 부르면 그 응답을 돌려준다. */
  held: Array<(body: unknown, status?: number) => void>;
}

function mockCountsApi(
  replies: PreviewReply[],
  patch: 'hang' | 'ok' = 'ok',
  deleteThenRules?: MaskingRule[],
): CountsHarness {
  const h: CountsHarness = { previewBodies: [], held: [] };
  let deleted = false;
  vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const method = init?.method ?? 'GET';
    if (url.includes('/v1/masking-rules/preview')) {
      h.previewBodies.push(JSON.parse(String(init?.body)) as CountsHarness['previewBodies'][number]);
      const reply = replies.shift() ?? { body: SN_R30_07_BODY };
      if (reply === 'defer') {
        return new Promise<Response>((resolve) => {
          h.held.push((body, status = 200) => resolve(jsonResponse(body, status)));
        });
      }
      return Promise.resolve(jsonResponse(reply.body, reply.status ?? 200));
    }
    if (method === 'PATCH') {
      if (patch === 'hang') return new Promise<Response>(() => undefined);
      const body = JSON.parse(String(init?.body)) as { enabled: boolean };
      const target = FIXTURE_RULES.find((r) => url.includes(`/v1/masking-rules/${r.ruleId}`));
      return Promise.resolve(jsonResponse({ ...(target ?? FIXTURE_RULES[0]), enabled: body.enabled }));
    }
    if (method === 'DELETE') {
      deleted = true;
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    return Promise.resolve(
      jsonResponse({ rules: deleted && deleteThenRules ? deleteThenRules : FIXTURE_RULES }),
    );
  });
  return h;
}

function cellOf(ruleName: string): HTMLElement {
  const row = screen.getByRole('switch', { name: `${ruleName} 활성화` }).closest('li');
  const cell = row?.querySelector<HTMLElement>('[data-testid="rule-hit-cell"]');
  if (!cell) throw new Error(`no hit cell for ${ruleName}`);
  return cell;
}

const totalText = (): string => screen.getByTestId('masked-total').textContent ?? '';

describe('MaskingRulesSection — [R35] 룰별 수 · 합계 · 강조', () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it('showsSampleCountAndTotalFromSnapshotResponse — 「샘플 n곳」 · 원소 없는 켜진 룰 = 빈 칸 · 낭독 영역 하나', async () => {
    mockCountsApi([]);
    renderSection();
    await waitFor(() => expect(cellOf('주민번호')).toHaveTextContent('샘플 1곳'));
    expect(cellOf('my-api-key').textContent).toBe(''); // 켜졌는데 원소 없음 = 모름(0 으로 안 그림)
    expect(totalText()).toBe('가려진 값 4곳');
    expect(document.querySelectorAll('[aria-live]')).toHaveLength(1); // 합계 줄은 낭독 영역 아님(DD-R35-11 ⓗ)
  });

  it('showsNoMatchAndDisabledLabels — count 0 = 「해당 없음」 · 꺼진 룰 = 「꺼짐」', async () => {
    const zero = { ...SN_R30_07_BODY, maskedCount: 0, ruleHits: [{ ruleId: 1, count: 0 }] };
    mockCountsApi([{ body: zero }, { body: zero }], 'hang');
    renderSection();
    await waitFor(() => expect(cellOf('주민번호')).toHaveTextContent('해당 없음'));
    fireEvent.click(screen.getByRole('switch', { name: 'my-api-key 활성화' }));
    expect(cellOf('my-api-key')).toHaveTextContent('꺼짐');
    await waitFor(() => expect(cellOf('주민번호')).toHaveTextContent('해당 없음'));
    expect(totalText()).toBe('가려진 값 0곳');
  });

  it('blanksCountsRightAfterToggleUntilFreshResponse — 토글 직후 넷째 칸 · 합계는 빈 자리 (AC-R35-10-11)', async () => {
    const h = mockCountsApi([{ body: SN_R30_07_BODY }, 'defer'], 'hang');
    renderSection();
    await waitFor(() => expect(cellOf('주민번호')).toHaveTextContent('샘플 1곳'));
    fireEvent.click(screen.getByRole('switch', { name: 'my-api-key 활성화' }));
    expect(cellOf('주민번호').textContent).toBe('');
    expect(totalText()).toBe('');
    await waitFor(() => expect(h.held).toHaveLength(1));
    h.held[0]?.(SN_R30_07_BODY);
    await waitFor(() => expect(cellOf('주민번호')).toHaveTextContent('샘플 1곳'));
  });

  it('keepsLatestCountsWhenEarlierToggleResponseArrivesLate — 토글 두 번 · 앞 응답이 늦게 와도 뒤 응답 수', async () => {
    const h = mockCountsApi([{ body: SN_R30_07_BODY }, 'defer', 'defer']);
    renderSection();
    await waitFor(() => expect(cellOf('주민번호')).toHaveTextContent('샘플 1곳'));
    const sw = screen.getByRole('switch', { name: 'my-api-key 활성화' });
    fireEvent.click(sw);
    await waitFor(() => expect(h.held).toHaveLength(1));
    await waitFor(() => expect(sw).not.toHaveAttribute('aria-disabled'));
    fireEvent.click(sw);
    await waitFor(() => expect(h.held).toHaveLength(2));
    h.held[1]?.({ ...SN_R30_07_BODY, maskedCount: 3, ruleHits: [{ ruleId: 1, count: 3 }] });
    await waitFor(() => expect(cellOf('주민번호')).toHaveTextContent('샘플 3곳'));
    h.held[0]?.({ ...SN_R30_07_BODY, maskedCount: 2, ruleHits: [{ ruleId: 1, count: 2 }] });
    await new Promise((r) => setTimeout(r, 20));
    expect(cellOf('주민번호')).toHaveTextContent('샘플 3곳');
    expect(totalText()).toBe('가려진 값 3곳');
  });

  it('keepsLatestCountsWhenEarlierSampleResponseArrivesLate — 샘플 소스 바꾸기 · 앞 응답이 늦게 와도 뒤 응답 수', async () => {
    const h = mockCountsApi([{ body: SN_R30_07_BODY }, 'defer', 'defer']);
    renderSection();
    await waitFor(() => expect(cellOf('주민번호')).toHaveTextContent('샘플 1곳'));
    fireEvent.click(screen.getByRole('button', { name: '직접 입력' }));
    fireEvent.change(screen.getByLabelText('직접 입력'), { target: { value: '{"a":"1"}' } });
    await waitFor(() => expect(h.held).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: '기본 샘플' }));
    await waitFor(() => expect(h.held).toHaveLength(2));
    h.held[1]?.(SN_R30_07_BODY);
    await waitFor(() => expect(cellOf('주민번호')).toHaveTextContent('샘플 1곳'));
    h.held[0]?.({ ...SN_R30_07_BODY, maskedCount: 9, ruleHits: [{ ruleId: 1, count: 9 }] });
    await new Promise((r) => setTimeout(r, 20));
    expect(cellOf('주민번호')).toHaveTextContent('샘플 1곳');
  });

  it('clearsCountsAndTotalOnPreviewFailure — 실패 → 실패 글 · 수 · 합계 비움 · 결과 글 남김 (AC-R35-10-12)', async () => {
    mockCountsApi([{ body: SN_R30_07_BODY }, { body: { error: 'boom' }, status: 500 }], 'hang');
    renderSection();
    await waitFor(() => expect(cellOf('주민번호')).toHaveTextContent('샘플 1곳'));
    fireEvent.click(screen.getByRole('switch', { name: 'my-api-key 활성화' }));
    expect(await screen.findByText('프리뷰를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument();
    expect(cellOf('주민번호').textContent).toBe('');
    expect(totalText()).toBe('');
    expect(document.querySelector('pre[aria-live]')?.textContent).toBe(SN_R30_07_BODY.masked);
    expect(document.querySelectorAll('mark')).toHaveLength(0);
  });

  it('clearsCountsOnEmptyCustomInput — 직접 입력 빈 값 → 수 · 합계 비움 (AC-R35-10-13)', async () => {
    mockCountsApi([]);
    renderSection();
    await waitFor(() => expect(cellOf('주민번호')).toHaveTextContent('샘플 1곳'));
    fireEvent.click(screen.getByRole('button', { name: '직접 입력' }));
    await waitFor(() => expect(cellOf('주민번호').textContent).toBe(''));
    expect(totalText()).toBe('');
  });

  it('drawsShapeAWhenResponseHasNoCountFields — 칸 없는 응답 = 수 칸 · 합계 줄 안 그림 (UXD-R35-25)', async () => {
    const old = { sample: '{"a":"1"}', masked: '{"a":"***"}', contentType: 'application/json' };
    mockCountsApi([{ body: old }]);
    renderSection();
    await waitFor(() => expect(document.querySelector('pre[aria-live]')?.textContent).toBe('{"a":"***"}'));
    expect(screen.queryAllByTestId('rule-hit-cell')).toHaveLength(0);
    expect(screen.queryByTestId('masked-total')).toBe(null);
  });

  it('wrapsMaskedSpansInMarkElements — 칠한 조각 = 가려진 값 · 끝에 닿은 조각도 칠함 (AC-R35-10-18)', async () => {
    const atEnd = { ...SN_R30_07_BODY, masked: '"***"', maskedSpans: [{ start: 0, end: 5 }] };
    mockCountsApi([{ body: SN_R30_07_BODY }, { body: atEnd }]);
    renderSection();
    await waitFor(() => expect(document.querySelectorAll('pre[aria-live] mark')).toHaveLength(4));
    const marks = [...document.querySelectorAll('pre[aria-live] mark')].map((m) => m.textContent);
    expect(marks).toEqual(['"880***********"', '"1234***************"', '"***"', '"***"']);
    expect(document.querySelector('pre[aria-live]')?.textContent).toBe(SN_R30_07_BODY.masked);
    fireEvent.click(screen.getByRole('button', { name: '직접 입력' }));
    fireEvent.change(screen.getByLabelText('직접 입력'), { target: { value: '"x"' } });
    await waitFor(() => expect(document.querySelector('pre[aria-live] mark')?.textContent).toBe('"***"'));
  });

  it('drawsPlainTextWhenSpansFailCheck — 겹침 · 길이 넘침 조각이면 mark 0 · 글자 그대로 (AC-R35-10-19)', async () => {
    const overlap = { ...SN_R30_07_BODY, maskedSpans: [{ start: 7, end: 23 }, { start: 20, end: 30 }] };
    const tooLong = { ...SN_R30_07_BODY, masked: '"***"', maskedSpans: [{ start: 0, end: 6 }] };
    mockCountsApi([{ body: overlap }, { body: tooLong }]);
    renderSection();
    await waitFor(() => expect(document.querySelector('pre[aria-live]')?.textContent).toBe(SN_R30_07_BODY.masked));
    expect(document.querySelectorAll('mark')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: '직접 입력' }));
    fireEvent.change(screen.getByLabelText('직접 입력'), { target: { value: '"x"' } });
    await waitFor(() => expect(document.querySelector('pre[aria-live]')?.textContent).toBe('"***"'));
    expect(document.querySelectorAll('mark')).toHaveLength(0);
  });

  it('deletesCustomRuleInPlaceAndFocusesSectionHeading — 삭제 누름 → 창 0 · 줄 사라짐 · h2 초점 (AC-R35-01-6 · UF-R35-07)', async () => {
    mockCountsApi([], 'ok', [FIXTURE_RULES[0] as MaskingRule]);
    renderSection();
    fireEvent.click(await screen.findByRole('button', { name: 'my-api-key 삭제' }));
    expect(screen.queryByRole('dialog')).toBe(null);
    await waitFor(() => expect(screen.queryByRole('switch', { name: 'my-api-key 활성화' })).toBe(null));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Masking rules' })).toHaveFocus());
  });

  it('locksOnlyTheSavingRowSwitch — 한 줄 저장 중 다른 줄 스위치는 눌린다 (AC-R35-02-4)', async () => {
    mockCountsApi([], 'hang');
    renderSection();
    const first = await screen.findByRole('switch', { name: '주민번호 활성화' });
    const second = screen.getByRole('switch', { name: 'my-api-key 활성화' });
    fireEvent.click(first);
    expect(first).toHaveAttribute('aria-disabled', 'true');
    expect(second).not.toHaveAttribute('aria-disabled');
    fireEvent.click(second);
    expect(second).toHaveAttribute('aria-checked', 'false');
  });
});
