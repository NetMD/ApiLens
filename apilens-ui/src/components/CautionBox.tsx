// [R35 · UXD-R35-08 · 10 · AC-R35-03-1] 「주의」 한 벌 — 바탕 caution-bg · 테 caution-line · 글자 caution-fg.
//   옛 amber 계단 한 조합(7줄)을 대신한다. 빨강을 쓰지 않는다 — 되돌릴 수 있는 상태 · 막지 않는 안내라서.
//   알약(pill) · 띠(banner)는 앞에 「멈춤」 그림말을 둔다(사용자 결정 D03 — 상태 점과 별개 · 선 + 역 모양 아님).
import type { ReactNode } from 'react';

type Variant = 'box' | 'pill' | 'banner';

interface Props {
  variant: Variant;
  icon?: ReactNode;
  role?: 'status' | 'alert' | 'note';
  className?: string;
  children: ReactNode;
}

const VARIANT_CLASS: Record<Variant, string> = {
  box: 'rounded-lg border border-caution-line bg-caution-bg p-4 text-caution-fg',
  pill: 'inline-flex items-center gap-1.5 rounded-xl border border-caution-line bg-caution-bg px-2.5 py-0.5 text-xs text-caution-fg',
  banner: 'flex items-center justify-center gap-2 border-b border-caution-line bg-caution-bg px-6 py-2 text-center text-sm text-caution-fg',
};

/** 멈춤 그림말 — 세로 막대 둘. 뜻은 옆 글자가 진다(aria-hidden). */
export function PauseGlyph(): ReactNode {
  return (
    <span aria-hidden className="inline-flex h-3 shrink-0 items-stretch gap-[3px]">
      <span className="w-[3px] rounded-sm bg-caution-fg" />
      <span className="w-[3px] rounded-sm bg-caution-fg" />
    </span>
  );
}

export function CautionBox({ variant, icon, role, className, children }: Props): ReactNode {
  const glyph = icon ?? (variant === 'box' ? null : <PauseGlyph />);
  return (
    <div role={role} className={`${VARIANT_CLASS[variant]}${className ? ` ${className}` : ''}`}>
      {glyph}
      {variant === 'box' ? children : <span>{children}</span>}
    </div>
  );
}
