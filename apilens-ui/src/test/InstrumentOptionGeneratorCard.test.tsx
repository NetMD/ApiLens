// InstrumentOptionGeneratorCard — 제목 · 스위치 이름 · 처음 값 · 빈 결과 · 복사 (모양 단언 0 · 옛 모양에서도 초록).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { InstrumentOptionGeneratorCard } from '../components/instrument/InstrumentOptionGeneratorCard';
import { ToastProvider } from '../components/Toast';

const writeText = vi.fn<(s: string) => Promise<void>>();

function renderCard(): void {
  render(
    <ToastProvider>
      <InstrumentOptionGeneratorCard />
    </ToastProvider>,
  );
}

describe('InstrumentOptionGeneratorCard', () => {
  beforeEach(() => {
    writeText.mockReset();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  });
  afterEach(() => vi.restoreAllMocks());

  it('showsHeadingAndTwoNamedSwitchesWithInitialValues', () => {
    renderCard();
    expect(screen.getByRole('heading', { level: 2, name: '-D 옵션 문자열 생성기 (영구화)' })).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'JDBC 파라미터 캡처 (-Dapilens.jdbc.capture-params)' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('switch', { name: 'JDBC ResultSet 캡처 (-Dapilens.jdbc.capture-result-set)' })).toHaveAttribute('aria-checked', 'false');
  });

  it('showsNormalEmptyNoticeAndDisablesCopyWhenNothingToAdd', () => {
    renderCard();
    expect(screen.getByLabelText('-D 옵션 문자열')).toHaveTextContent('기동 기본값 그대로예요 — 붙일 -D 가 없어요 (정상)');
    expect(screen.getByRole('button', { name: '-D 옵션 문자열 복사' })).toBeDisabled();
  });

  it('copiesGeneratedStringOnceAndShowsCopiedLabelAndToast', async () => {
    writeText.mockResolvedValue(undefined);
    renderCard();
    fireEvent.click(screen.getByRole('switch', { name: 'JDBC ResultSet 캡처 (-Dapilens.jdbc.capture-result-set)' }));
    fireEvent.click(screen.getByRole('button', { name: '-D 옵션 문자열 복사' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(writeText.mock.calls[0]?.[0]).toContain('-Dapilens.jdbc.capture-result-set');
    expect(await screen.findByText('복사됨 ✓')).toBeInTheDocument();
    expect(await screen.findByText('붙여넣기용으로 복사했어요')).toBeInTheDocument();
  });

  it('showsFailureToastWhenClipboardRejects', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    renderCard();
    fireEvent.click(screen.getByRole('switch', { name: 'JDBC ResultSet 캡처 (-Dapilens.jdbc.capture-result-set)' }));
    fireEvent.click(screen.getByRole('button', { name: '-D 옵션 문자열 복사' }));
    expect(await screen.findByText('복사 실패 — 박스 내용을 직접 선택해 복사해 주세요')).toBeInTheDocument();
  });
});
