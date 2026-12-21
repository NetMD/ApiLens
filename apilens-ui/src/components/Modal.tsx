// [Phase H] SH-05 / SH-09 — 표준 Modal 컴포넌트.
//
// a11y 5종 의무:
//   1. role="dialog"
//   2. aria-modal="true"
//   3. aria-labelledby (제목 id 연결)
//   4. focus trap (useFocusTrap)
//   5. backdrop click → onClose
//
// SH-09: 첫 focus = 사용자가 의도하지 않은 Enter 로 액션 실행 방지 → initialFocusRef 권장 (취소 버튼).
// backdrop: bg-stone-900/60 (글래스모피즘 금지).
// [R35 · DD-R35-13 · UXD-R35-05 · CM-R35-10] 모달 상자 = 세 부분(제목 · 본문 · footer) · 폭 최대 480.
//   footer 가 없으면 단추 줄 없이 제목 + 본문만 그린다(옛 소비처도 그대로 선다).
//   본문은 창 높이에서 넘치면 세로로 굴리고(SB-R35-05) 넘칠 때만 탭 정지를 둔다 — 단추 줄은 늘 화면 안이다.
//   returnFocusRef = 닫힐 때 먼저 받을 요소(DD-R35-15 · Services 삭제 뒤 다음 행).
import { useEffect, useId, useRef } from 'react';
import type { ReactNode, RefObject } from 'react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useOverflowTabStop } from '../hooks/useOverflowTabStop';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** SH-09 — 모달 열림 시 첫 focus 대상 (권장: [취소] 버튼). */
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** [R35 · DD-R35-13] 단추 줄 — 오른쪽 정렬 · [취소] → 실행 차례. */
  footer?: ReactNode;
  /** [R35 · DD-R35-15] 닫힐 때 먼저 받을 요소(붙어 있고 잠기지 않았을 때만). */
  returnFocusRef?: RefObject<HTMLElement | null>;
}

export function Modal(props: ModalProps): ReactNode {
  const { open, onClose, title, children, footer } = props;
  const titleId = useId();
  const containerRef = useFocusTrap<HTMLDivElement>({
    active: open,
    onEscape: onClose,
    ...(props.initialFocusRef ? { initialFocusRef: props.initialFocusRef } : {}),
    ...(props.returnFocusRef ? { returnFocusRef: props.returnFocusRef } : {}),
  });

  // body 스크롤 잠금 — 모달 열림 동안 배경 스크롤 방지.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      // SH-05 #5 — backdrop click → onClose
      className="fixed inset-0 z-40 flex items-center justify-center bg-stone-900/60 p-4"
      onMouseDown={(e) => {
        // backdrop 자체 클릭만 닫기. 모달 내부 mousedown 은 stopPropagation.
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={containerRef}
        // SH-05 #1~#4
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[calc(100vh-2rem)] w-full max-w-[480px] flex-col rounded-lg border border-stone-200 bg-white shadow-xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2 id={titleId} className="border-b border-stone-200 px-6 py-4 text-[17px] font-semibold text-stone-900">
          {title}
        </h2>
        <ModalBody label={title}>{children}</ModalBody>
        {footer !== undefined && (
          <div className="flex justify-end gap-2 border-t border-stone-200 px-6 py-3.5">{footer}</div>
        )}
      </div>
    </div>
  );
}

/** 본문 — 넘칠 때만 탭 정지(SB-R35-05). 창이 닫히면 요소가 사라져 다시 열면 맨 위다. */
function ModalBody({ label, children }: { label: string; children: ReactNode }): ReactNode {
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const tabStop = useOverflowTabStop(bodyRef, `${label} 내용`);
  return (
    <div
      ref={bodyRef}
      {...tabStop}
      className="min-h-0 flex-1 overflow-y-auto px-6 py-[18px] text-sm text-stone-500 [overflow-wrap:anywhere]"
    >
      {children}
    </div>
  );
}
