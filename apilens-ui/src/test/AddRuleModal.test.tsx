// AddRuleModal — 이름 · 첫 초점 · 꺼짐 조건 · 오류 글자 · 요청 본문 · 닫힘 (모양 단언 0 · 옛 모양에서도 초록).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AddRuleModal } from '../components/settings/AddRuleModal';
import { ToastProvider } from '../components/Toast';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function renderModal(onClose = vi.fn()): typeof onClose {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <AddRuleModal open onClose={onClose} />
      </ToastProvider>
    </QueryClientProvider>,
  );
  return onClose;
}

function fill(name: string, type: string, pattern: string): void {
  fireEvent.change(screen.getByLabelText('이름'), { target: { value: name } });
  fireEvent.change(screen.getByLabelText('타입'), { target: { value: type } });
  fireEvent.change(screen.getByLabelText('패턴'), { target: { value: pattern } });
}

describe('AddRuleModal', () => {
  afterEach(() => vi.restoreAllMocks());

  it('namesDialogAndFocusesNameFieldFirst', async () => {
    renderModal();
    expect(screen.getByRole('dialog', { name: '룰 추가' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('이름')).toHaveFocus());
  });

  it('keepsAddDisabledUntilNameAndPatternFilled', () => {
    renderModal();
    expect(screen.getByRole('button', { name: '추가' })).toBeDisabled();
    fill('카드', 'field_name', 'card');
    expect(screen.getByRole('button', { name: '추가' })).toBeEnabled();
  });

  it('showsRegexErrorLinkedToPatternOnInvalidRegex', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderModal();
    fill('깨진', 'regex', '(abc');
    fireEvent.click(screen.getByRole('button', { name: '추가' }));
    expect(screen.getByText('정규식 패턴이 올바르지 않아요.')).toHaveAttribute('id', 'add-rule-error');
    expect(screen.getByLabelText('패턴')).toHaveAttribute('aria-describedby', 'add-rule-error');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('showsSameRegexErrorOnServer400AndToastOn5xx', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(json({ error: 'bad' }, 400));
    renderModal();
    fill('a', 'field_name', 'b');
    fireEvent.click(screen.getByRole('button', { name: '추가' }));
    expect(await screen.findByText('정규식 패턴이 올바르지 않아요.')).toBeInTheDocument();
    spy.mockResolvedValueOnce(json({ error: 'boom' }, 500));
    fireEvent.click(screen.getByRole('button', { name: '추가' }));
    expect(await screen.findByText('변경 실패 — 잠시 후 다시 시도해 주세요')).toBeInTheDocument();
  });

  it('sendsTrimmedFourFieldBodyAndClosesOnceOnSuccess', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockImplementation((_i, init) =>
      Promise.resolve(
        (init?.method ?? 'GET') === 'POST'
          ? json({ ruleId: 9, name: 'n', ruleType: 'field_name', pattern: 'p', maskStrategy: 'full', enabled: true, isDefault: false }, 201)
          : json({ rules: [] }),
      ),
    );
    const onClose = renderModal();
    fill('  n  ', 'field_name', '  p ');
    fireEvent.click(screen.getByRole('button', { name: '추가' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    const post = spy.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ name: 'n', ruleType: 'field_name', pattern: 'p', maskStrategy: 'full' });
  });

  it('locksCancelWhileSaving', async () => {
    vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise<Response>(() => undefined));
    renderModal();
    fill('a', 'field_name', 'b');
    fireEvent.click(screen.getByRole('button', { name: '추가' }));
    await waitFor(() => expect(screen.getByRole('button', { name: '취소' })).toBeDisabled());
  });
});

// [R35 · DVS-R35-1 · TN-3] 창이 다시 그려져도 첫 초점을 다시 잡지 않는다 — 옛 useFocusTrap 은 매 렌더 효과가 돌아
//   글자를 칠 때마다 초점이 이름 칸으로 끌려갔다.
describe('AddRuleModal — 다시 그림 뒤 초점', () => {
  afterEach(() => vi.restoreAllMocks());

  it('keepsFocusOnPatternFieldWhileTypingTwoCharacters', async () => {
    renderModal();
    await waitFor(() => expect(screen.getByLabelText('이름')).toHaveFocus());
    const patternField = screen.getByLabelText('패턴');
    patternField.focus();
    fireEvent.change(patternField, { target: { value: 'a' } });
    fireEvent.change(patternField, { target: { value: 'ab' } });
    await new Promise((r) => setTimeout(r, 20));
    expect(patternField).toHaveFocus();
  });
});
