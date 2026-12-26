// [Phase R36] AC-R36-03-1~14 — 요청을 「주소」로 볼지 「이름」으로 볼지: 기억 자리 하나 + 보이는 글자를 고르는 함수.
//
// 사용자 명시 결정(UD-R36-2 원문): 「주소 · 브라우저가 기억 · 주소 없는 줄은 이름」 · UQ-R36-5 「상세 머리도 선택을 따름」 (비협상).
//   CLAUDE.md 「UI 디자인 철학」 인용: 「노드 그래프 (mind-map 스타일)」 — 그래프 노드 · 이음줄 · 고른 구간 카드는 이 선택을 안 따른다.
//   - 표시 방식은 조회 조건이 아니다 — 주소 줄(URL)에도 `viewKey` 에도 넣지 않는다(바꿔도 서버 요청 0 · AC-R36-03-8).
//   - 목록 · 끊긴 요청 칸 · 말풍선 · 상세 머리가 모두 이 파일의 함수로 글자를 고른다(주소 유무 판정 = hasAddress 한 곳).
import { useSyncExternalStore } from 'react';
import type { SpanDetail, TraceSummary } from '../types/api';
import { shortenOperation } from './format';
import { clientCallText } from './spanLabels';

export type DisplayMode = 'address' | 'name';
export const DISPLAY_MODE_STORAGE_KEY = 'apilens.displayMode';

// 처음 쓰일 때 한 번 읽고 그 뒤는 이 값만 본다 — 다른 탭의 값이 새지 않고, 쓰기가 막힌 브라우저에서도 누른 값이 되돌아가지 않는다.
//   이미 열려 있던 다른 탭은 새로 고칠 때 따른다(storage 사건은 듣지 않는다).
let memory: DisplayMode | null = null;
const listeners = new Set<() => void>();

function currentMode(): DisplayMode {
  if (memory === null) {
    try {
      memory = localStorage.getItem(DISPLAY_MODE_STORAGE_KEY) === 'name' ? 'name' : 'address';
    } catch {
      memory = 'address'; // 기억 자리가 없거나 막힘 — 처음 값(주소)
    }
  }
  return memory;
}

/** 표시 방식을 바꾼다 — 메모리 값 → 기억 자리(못 쓰면 새로 고칠 때까지만 남음) → 구독한 화면에 알림. */
export function setDisplayMode(next: DisplayMode): void {
  memory = next;
  try {
    localStorage.setItem(DISPLAY_MODE_STORAGE_KEY, next);
  } catch {
    /* 메모리 값으로 남는다 */
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** 지금 표시 방식과 바꾸는 함수 — 대시보드와 상세 머리가 같은 값을 본다. */
export function useDisplayMode(): readonly [DisplayMode, (next: DisplayMode) => void] {
  return [useSyncExternalStore(subscribe, currentMode), setDisplayMode];
}

/** 주소가 있는가 — null · 칸 없음(옛 수집기 응답) · 빈 글자는 모두 「없음」이다. */
export function hasAddress<T extends { rootAddress?: string | null }>(t: T): t is T & { rootAddress: string } {
  return typeof t.rootAddress === 'string' && t.rootAddress !== '';
}

/** 마우스 올림 글 두 줄 — 첫 줄 = 보이는 쪽의 전체 글자(잘려도 여기서 다 본다) · 둘째 줄 = 반대쪽(UXD-R36-2). */
function twoLineTitle(address: string, operation: string, mode: DisplayMode): string {
  return mode === 'address' ? `${address}\n${operation}` : `${operation}\n${address}`;
}

/**
 * 목록 줄 · 끊긴 요청 칸 줄(`row`)과 차트 말풍선(`tooltip`)의 요청 글자.
 * 주소가 없으면 v0.12.0 과 글자 하나까지 같다 — `row` = 줄인 이름 + 올림 글 이름 원문 · `tooltip` = 이름 원문(올림 글 없음).
 */
export function rowLabel(
  t: { rootOperation: string; rootAddress?: string | null },
  mode: DisplayMode,
  place: 'row' | 'tooltip',
): { text: string; title?: string } {
  const name = place === 'row' ? shortenOperation(t.rootOperation) : t.rootOperation;
  const text = hasAddress(t) && mode === 'address' ? t.rootAddress : name;
  if (place === 'tooltip') return { text };
  return { text, title: hasAddress(t) ? twoLineTitle(t.rootAddress, t.rootOperation, mode) : t.rootOperation };
}

/**
 * 상세 머리 글자(기획 §14 갈래 표). 주소는 목록과 같은 값(응답 요약의 `rootAddress`)만 쓴다 — 뿌리 구간 속성으로 다시
 * 만들지 않는다(목록에는 이름, 머리에는 주소로 보이는 일이 없게 · AC-R36-03-11).
 *   ① 뿌리가 밖으로 나간 호출(CLIENT)이면 메서드 · 호스트:포트 · 경로 — 두 방식이 같다
 *   ② 주소가 있으면 방식에 따라 주소 / 줄인 이름   ③ 그 밖은 줄인 이름
 */
export function detailHeadLabel(
  trace: TraceSummary,
  spans: ReadonlyArray<SpanDetail>,
  mode: DisplayMode,
): { text: string; title: string } {
  const operation = trace.rootOperation;
  const root = spans.find((s) => s.parentSpanId === null) ?? spans[0];
  if (root?.spanKind === 'CLIENT') {
    return { text: shortenOperation(clientCallText(root.attributes) ?? operation), title: operation };
  }
  if (hasAddress(trace)) {
    return {
      text: mode === 'address' ? trace.rootAddress : shortenOperation(operation),
      title: twoLineTitle(trace.rootAddress, operation, mode),
    };
  }
  return { text: shortenOperation(operation), title: operation };
}
