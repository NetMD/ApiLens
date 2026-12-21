// Stepper — 이름 · 지금 단계 · 라벨 글자 · 역에 누르는 역할 0 · 그림 aria-hidden (모양 단언 0).
import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { Stepper } from '../components/Stepper';

const STEPS = ['Server URL', 'Service Name', 'Capture Options', 'JVM 옵션'] as const;

describe('Stepper', () => {
  it('namesListAndMarksOnlyCurrentStep', () => {
    render(<Stepper current={3} steps={STEPS} />);
    const list = screen.getByRole('list', { name: 'Setup steps' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(4);
    const current = items.filter((li) => li.getAttribute('aria-current') === 'step');
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveTextContent('Step 3 · Capture Options');
  });

  it('showsStepLabelsAsOneTextEach', () => {
    render(<Stepper current={1} steps={STEPS} />);
    STEPS.forEach((label, i) => {
      expect(screen.getByText(`Step ${i + 1} · ${label}`)).toBeInTheDocument();
    });
  });

  it('keepsStationsNonInteractiveAndGraphicsHidden', () => {
    const { container } = render(<Stepper current={2} steps={STEPS} />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    // 글자 아닌 그림 요소(점 · 선)는 모두 aria-hidden 이다.
    const graphics = Array.from(container.querySelectorAll('li span')).filter(
      (el) => (el.textContent ?? '').trim() === '',
    );
    expect(graphics.length).toBeGreaterThan(0);
    graphics.forEach((g) => expect(g.closest('[aria-hidden]')).not.toBeNull());
  });
});
