// Modal · useFocusTrap — 첫 초점 · 다시 그림에도 초점 유지 · 닫힘 되돌림 한 번 · returnFocusRef 갈래 (DD-R35-13 · 15 · 정정 DVS-R35-1).
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useRef, useState } from 'react';
import { Modal } from '../components/Modal';

function Harness({ withReturn = false, removeReturn = false }: { withReturn?: boolean; removeReturn?: boolean }): React.ReactNode {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const returnRef = useRef<HTMLButtonElement | null>(null);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>열기</button>
      {!(removeReturn && !open) && (
        <button type="button" ref={returnRef}>다음 행</button>
      )}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="확인"
        initialFocusRef={cancelRef}
        {...(withReturn ? { returnFocusRef: returnRef } : {})}
        footer={
          <>
            <button type="button" ref={cancelRef} onClick={() => setOpen(false)}>취소</button>
            <button type="button">실행</button>
          </>
        }
      >
        <input aria-label="사유" value={text} onChange={(e) => setText(e.target.value)} />
      </Modal>
    </div>
  );
}

async function openModal(): Promise<void> {
  const opener = screen.getByRole('button', { name: '열기' });
  opener.focus();
  fireEvent.click(opener);
  await waitFor(() => expect(screen.getByRole('button', { name: '취소' })).toHaveFocus());
}

describe('Modal · useFocusTrap', () => {
  it('rendersTitleBodyAndFooterWithInitialFocusOnCancel', async () => {
    render(<Harness />);
    await openModal();
    expect(screen.getByRole('dialog', { name: '확인' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '실행' })).toBeInTheDocument();
  });

  it('keepsFocusInsideWhileParentRerendersAndReturnsOnceOnClose', async () => {
    render(<Harness />);
    await openModal();
    const input = screen.getByLabelText('사유');
    input.focus();
    fireEvent.change(input, { target: { value: 'a' } });
    fireEvent.change(input, { target: { value: 'ab' } });
    expect(input).toHaveFocus();
    const opener = screen.getByRole('button', { name: '열기' });
    const focusSpy = vi.spyOn(opener, 'focus');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(opener).toHaveFocus();
    expect(focusSpy).toHaveBeenCalledTimes(1);
  });

  it('returnsFocusToReturnFocusRefWhenConnected', async () => {
    render(<Harness withReturn />);
    await openModal();
    fireEvent.click(screen.getByRole('button', { name: '취소' }));
    expect(screen.getByRole('button', { name: '다음 행' })).toHaveFocus();
  });

  it('fallsBackToOpenerWhenReturnTargetIsDetached', async () => {
    render(<Harness withReturn removeReturn />);
    await openModal();
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: '취소' }));
    });
    expect(screen.getByRole('button', { name: '열기' })).toHaveFocus();
  });
});
