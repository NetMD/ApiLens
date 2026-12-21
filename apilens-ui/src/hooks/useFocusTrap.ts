// [Phase H] SH-05 / SH-09 — Modal a11y 5종 + focus trap 표준 훅.
//
// 사용처: Modal.tsx (skip confirm + 삭제 confirm 공통).
// 기능:
//   1. 모달 열림 시 첫 focusable element 또는 initialFocus 로 포커스 이동
//   2. Tab / Shift+Tab 모달 안에서만 순환 (focus trap)
//   3. ESC → onClose 호출
//   4. 모달 닫힘 시 포커스 되돌림 — [R35 · DD-R35-15] ① returnFocusRef ② 열 때의 요소 ③ 아무것도 안 함
//
// 사용자 명시 비협상 결정 — impeccable a11y.
// [R35 · 정정 DVS-R35-1] 옛 효과는 의존에 onEscape · initialFocusRef 를 두어 부모가 다시 그릴 때마다
//   (인라인 화살 함수라 매번 새 값) 정리 → 다시 실행을 돌았다. 그때마다 「이전 요소」를 창 안 요소로 다시 잡고
//   정리 단계에서 그 요소로 초점을 되돌려 입력 중 초점이 튀었다. 이제 효과 의존은 active 하나다:
//   onEscape 는 ref 로 최신 값을 읽고, 이전 요소는 거짓 → 참일 때만 잡고, 되돌림은 참 → 거짓(또는 떼어짐) 때 한 번이다.
import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface UseFocusTrapOptions {
  /** trap 활성화 여부 (모달 open prop 과 연결). */
  active: boolean;
  /** ESC 키 누름 시 호출. */
  onEscape?: () => void;
  /** 열림 시 첫 focus 대상. 미지정 시 첫 focusable element. SH-09 권장: [취소] 버튼. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** [R35 · DD-R35-15] 닫힐 때 먼저 받을 요소. 문서에 붙어 있고 잠기지 않았을 때만 쓴다. */
  returnFocusRef?: RefObject<HTMLElement | null>;
}

/** [R35 · 정정 DVS-R35-2 ⓒ] 늦은 초점 요청의 받을 요소 조건 — 문서에 붙어 있고 잠기지 않았다. */
export function canReceiveFocus(el: HTMLElement | null | undefined): el is HTMLElement {
  if (!el || !el.isConnected || typeof el.focus !== 'function') return false;
  return !(el as HTMLButtonElement).disabled;
}

/**
 * Focus trap + ESC 처리 표준 훅. 반환되는 ref 를 trap 컨테이너 element 에 연결한다.
 */
export function useFocusTrap<T extends HTMLElement>(
  options: UseFocusTrapOptions,
): RefObject<T | null> {
  const { active } = options;
  const containerRef = useRef<T | null>(null);
  // 최신 값을 ref 로 읽는다 — 효과를 다시 돌리지 않으려는 것(정정 DVS-R35-1).
  const latestRef = useRef(options);
  useEffect(() => {
    latestRef.current = options;
  });

  useEffect(() => {
    if (!active) return;

    // 거짓 → 참일 때 한 번만 잡는다(이 효과는 active 가 바뀔 때만 돈다).
    const previous = document.activeElement as HTMLElement | null;

    // 첫 focus 이동 — 다음 tick 에 (모달 render 완료 후). initialFocusRef 가 넘치는 본문보다 이긴다(LP-R35-16).
    const focusFirst = (): void => {
      const initial = latestRef.current.initialFocusRef?.current;
      if (initial) {
        initial.focus();
        return;
      }
      const container = containerRef.current;
      if (!container) return;
      const firstFocusable = container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)[0];
      firstFocusable?.focus();
    };
    const tid = window.setTimeout(focusFirst, 0);

    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        latestRef.current.onEscape?.();
        return;
      }
      if (e.key !== 'Tab') return;

      const container = containerRef.current;
      if (!container) return;
      const focusables = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!first || !last) {
        e.preventDefault();
        return;
      }
      const activeEl = document.activeElement as HTMLElement | null;
      if (e.shiftKey) {
        if (activeEl === first || !container.contains(activeEl)) {
          e.preventDefault();
          last.focus();
        }
      } else if (activeEl === last || !container.contains(activeEl)) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(tid);
      document.removeEventListener('keydown', handleKeyDown);
      // [R35 · DD-R35-15] 참 → 거짓(또는 떼어짐) 때 한 번 — ① returnFocusRef ② 열 때의 요소 ③ 안 함.
      const preferred = latestRef.current.returnFocusRef?.current;
      if (canReceiveFocus(preferred)) {
        preferred.focus();
      } else if (canReceiveFocus(previous)) {
        previous.focus();
      }
    };
  }, [active]);

  return containerRef;
}
