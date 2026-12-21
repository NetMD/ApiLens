// [R35 · DD-R35-14 · UXD-R35-20 · UF-R35-01] 구역 제목 h2 — 구역 메뉴 · 다시 시도 · 삭제 뒤 초점을 받는 자리.
//   tabIndex={-1} 이라 Tab 차례에는 안 든다. 스크립트 초점에도 고리가 보이도록 focus: 를 쓴다(정정 DVS-R35-22).
import type { ReactNode, Ref } from 'react';

interface Props {
  id: string;
  children: ReactNode;
  ref?: Ref<HTMLHeadingElement>;
}

export function SectionHeading({ id, children, ref }: Props): ReactNode {
  return (
    <h2
      id={id}
      ref={ref}
      tabIndex={-1}
      className="scroll-mt-4 rounded-sm text-base font-medium text-stone-900 focus:outline-3 focus:outline-offset-2 focus:outline-stone-900"
    >
      {children}
    </h2>
  );
}
