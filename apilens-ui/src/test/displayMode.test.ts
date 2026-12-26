// lib/displayMode.ts — 표시 방식 기억 자리 · 목록 줄 / 말풍선 글자 · 상세 머리 갈래.
// 비협상 AC-R36-03-1 원문: 「처음 온 사람의 표시 방식은 주소다」 — 정방향 동사만(EXT-003).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { DISPLAY_MODE_STORAGE_KEY, detailHeadLabel, rowLabel } from '../lib/displayMode';
import type { DisplayMode } from '../lib/displayMode';
import type { SpanDetail, TraceSummary } from '../types/api';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

function fakeStore(initial: Record<string, string> = {}): { store: Store; data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return { data, store: { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) } };
}

/** 새로 고침 흉내 — 모듈을 처음부터 다시 읽어 메모리 값을 비운다. */
async function reload(store: Store): Promise<typeof import('../lib/displayMode')> {
  vi.stubGlobal('localStorage', store);
  vi.resetModules();
  return import('../lib/displayMode');
}

describe('useDisplayMode — 기억 자리', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('startsWithTheAddressAndRemembersTheChoiceAcrossReloads — 이름 → 새로 고침 → 이름 → 주소', async () => {
    const { store, data } = fakeStore();
    const first = await reload(store);
    const hook = renderHook(() => first.useDisplayMode());
    expect(hook.result.current[0]).toBe('address');
    expect(data.size).toBe(0); // 읽기만으로는 쓰지 않는다
    act(() => hook.result.current[1]('name'));
    expect(hook.result.current[0]).toBe('name');

    const second = await reload(store);
    const again = renderHook(() => second.useDisplayMode());
    expect(again.result.current[0]).toBe('name');
    act(() => again.result.current[1]('address'));

    const third = await reload(store);
    expect(renderHook(() => third.useDisplayMode()).result.current[0]).toBe('address');
  });

  it('usesTheAddressForAnUnknownStoredValue', async () => {
    const m = await reload(fakeStore({ [DISPLAY_MODE_STORAGE_KEY]: 'NAME' }).store);
    expect(renderHook(() => m.useDisplayMode()).result.current[0]).toBe('address');
  });

  it('keepsTheChoiceInMemoryForEveryScreenWhenTheStoreThrows — 새로 고치면 주소', async () => {
    const boom = (): never => {
      throw new Error('storage denied');
    };
    const blocked: Store = { getItem: boom, setItem: boom };
    const m = await reload(blocked);
    const dashboard = renderHook(() => m.useDisplayMode());
    const detail = renderHook(() => m.useDisplayMode());
    act(() => dashboard.result.current[1]('name'));
    expect([dashboard.result.current[0], detail.result.current[0]]).toEqual(['name', 'name']);
    const next = await reload(blocked);
    expect(renderHook(() => next.useDisplayMode()).result.current[0]).toBe('address');
  });

  it('readsTheStoreOnceSoAnotherTabCannotChangeAnOpenScreen', async () => {
    const { store, data } = fakeStore();
    const m = await reload(store);
    const hook = renderHook(() => m.useDisplayMode());
    data.set(DISPLAY_MODE_STORAGE_KEY, 'name'); // 다른 탭이 바꿈
    hook.rerender();
    expect(hook.result.current[0]).toBe('address');
  });
});

const OP = 'com.acme.OrderController#get';
const SHORT = 'OrderController#get';
const ADDR = 'GET /api/orders/{id}';

describe('rowLabel — 목록 줄 · 말풍선', () => {
  it.each([
    ['null', { rootOperation: OP, rootAddress: null }],
    ['칸 없음(옛 수집기)', { rootOperation: OP }],
    ['빈 글자', { rootOperation: OP, rootAddress: '' }],
  ])('keepsTheOldTextWithoutAnAddress — %s · 두 방식 같음', (_label, t) => {
    for (const mode of ['address', 'name'] as const) {
      expect(rowLabel(t, mode, 'row')).toEqual({ text: SHORT, title: OP });
      expect(rowLabel(t, mode, 'tooltip')).toEqual({ text: OP });
    }
  });

  it('showsTheChosenSideFirstAndTheOtherSideInTheTitle', () => {
    const t = { rootOperation: OP, rootAddress: ADDR };
    expect(rowLabel(t, 'address', 'row')).toEqual({ text: ADDR, title: `${ADDR}\n${OP}` });
    expect(rowLabel(t, 'name', 'row')).toEqual({ text: SHORT, title: `${OP}\n${ADDR}` });
    expect(rowLabel(t, 'address', 'tooltip')).toEqual({ text: ADDR });
    expect(rowLabel(t, 'name', 'tooltip')).toEqual({ text: OP });
  });
});

// AC-R36-03-14 · 03-11 — 기획 §14 상세 머리 갈래 표 여덟 줄(TH-R36-5 · 6 은 R31 의 CLIENT 글자 규칙 AC-R31-37 을 잇는다).
describe('detailHeadLabel — 상세 머리 갈래', () => {
  const CLIENT_OP = 'HTTP POST 192.0.2.39:1234/v1/chat';
  const CLIENT_ATTRS = { 'http.method': 'POST', 'http.url': 'http://192.0.2.39:1234/v1/chat', 'server.address': '192.0.2.39', 'server.port': 1234 };
  const route = { 'http.method': 'GET', 'http.route': '/api/orders/{id}', 'http.url': '/api/orders/42' };

  it.each<[string, SpanDetail['spanKind'], string, Record<string, unknown>, string | null, string, string]>([
    ['TH-R36-1 주소 있음', 'SERVER', OP, route, ADDR, ADDR, SHORT],
    ['TH-R36-2 속성은 있으나 요약에 주소 없음', 'SERVER', OP, route, null, SHORT, SHORT],
    ['TH-R36-3 실제 경로만 있음', 'SERVER', OP, { 'http.method': 'GET', 'http.url': '/a/42' }, null, SHORT, SHORT],
    ['TH-R36-4 옛 agent 기록', 'SERVER', OP, {}, null, SHORT, SHORT],
    ['TH-R36-5 CLIENT', 'CLIENT', CLIENT_OP, CLIENT_ATTRS, null, 'POST 192.0.2.39:1234/v1/chat', 'POST 192.0.2.39:1234/v1/chat'],
    ['TH-R36-6 CLIENT 속성 없음', 'CLIENT', CLIENT_OP, {}, null, CLIENT_OP, CLIENT_OP],
    ['TH-R36-7 그 밖', 'INTERNAL', OP, {}, null, SHORT, SHORT],
    ['TH-R36-8 그 밖 · 속성 있음', 'INTERNAL', OP, route, null, SHORT, SHORT],
  ])('showsTheTextOfTheBranchTable — %s', (_label, spanKind, op, attributes, rootAddress, inAddress, inName) => {
    const base = { serviceName: 'svc', startTime: 0, status: 'OK' as const };
    const trace: TraceSummary = { ...base, traceId: 't', rootOperation: op, durationMs: 1, spanCount: 2, hasError: false, rootAddress };
    const root: SpanDetail = { ...base, spanId: 'r', parentSpanId: null, operationName: op, spanKind, endTime: 1, attributes };
    const child: SpanDetail = { ...root, spanId: 'c', parentSpanId: 'r', spanKind: 'CLIENT', attributes: CLIENT_ATTRS };
    const head = (mode: DisplayMode): { text: string; title: string } => detailHeadLabel(trace, [child, root], mode);
    expect([head('address').text, head('name').text]).toEqual([inAddress, inName]);
    expect(head('address').title).toBe(rootAddress === null ? op : `${ADDR}\n${op}`);
  });
});
