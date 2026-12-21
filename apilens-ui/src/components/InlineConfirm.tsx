// [R35 · DD-R35-16 · UXD-R35-06 · UF-R35-05] 제자리 확인 상자 — 정리 · 최적화 · 철회 셋이 같은 조각을 쓴다.
//   물음 글을 단추 줄 앞에 둔다(문서 차례도 물음이 먼저). 단추는 그리지 않는다 — 부르는 쪽이 children 으로 넘긴다
//   (disabled= 식 글자를 부르는 쪽에 남겨 G-R35-05 의 줄 수가 그대로다 · 정정 AX-R35-ui-5).
//   열리면 [취소](cancelRef) 로 초점 · 닫히면(취소 · 끝남) returnFocusRef 로 되돌린다 — 단, 초점이 이 상자 안에 있었고
//   지금 body 로 떨어졌을 때만(정정 DVS-R35-10 공통 규칙 ⓑ). 받을 요소가 떼어졌거나 잠겼으면 옮기지 않는다(ⓐ · ⓒ).
//   그 이름은 물음 글이다 — role="group" + aria-labelledby(정정 DVS-R35-14).
import { useEffect, useId, useRef } from 'react';
import type { ReactNode, RefObject } from 'react';
import { canReceiveFocus } from '../hooks/useFocusTrap';

interface Props {
  question: ReactNode;
  cancelRef: RefObject<HTMLButtonElement | null>;
  returnFocusRef: RefObject<HTMLElement | null>;
  children: ReactNode;
}

export function InlineConfirm({ question, cancelRef, returnFocusRef, children }: Props): ReactNode {
  const questionId = useId();
  const wasInsideRef = useRef(false);

  useEffect(() => {
    const cancel = cancelRef.current;
    if (canReceiveFocus(cancel)) cancel.focus();
    return () => {
      const target = returnFocusRef.current;
      const active = document.activeElement;
      const lostToBody = active === null || active === document.body;
      if (wasInsideRef.current && lostToBody && canReceiveFocus(target)) target.focus();
    };
    // 열림 · 닫힘 한 번씩만 — 두 ref 는 같은 객체라 의존에 안 둔다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      role="group"
      aria-labelledby={questionId}
      onFocus={() => {
        wasInsideRef.current = true;
      }}
      onBlur={(e) => {
        // 상자 밖 다른 요소로 옮겨 갔을 때만 거둔다(상자가 사라져 body 로 떨어질 때는 relatedTarget 이 null).
        if (e.relatedTarget !== null && !e.currentTarget.contains(e.relatedTarget as Node)) {
          wasInsideRef.current = false;
        }
      }}
      className="rounded-md bg-stone-100 px-3 py-3"
    >
      <p id={questionId} className="text-sm font-semibold text-stone-900">
        {question}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}
