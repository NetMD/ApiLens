// Legend — 그래프 카드 머리의 span 종류 색 범례.
//
// [R34 · UXD-R34-13 · 부록 B5.1] 옛 결정 「그래프 아래 줄 · 점 색 = SVG 노드와 같은 날 hex · 꼬리에 크기 안내」(F2 fix²) →
//   R34 노선도에서 「그래프 카드 머리 · 점 = 토큰 클래스(bg-span-*) · 크기 안내 지움」으로 바뀜.
//   역 크기가 걸린 시간을 안 읽게 되어(INV-R34-02) 크기 안내 글은 거짓이 된다 — 지운다(UC-R34-37 · AC-R34-04-2).
//
// 차례 (UC-R34-29 · AC-06): browser → service → db → external.
// CLAUDE.md 「UI 디자인 철학」 인용: 「수평 시간 흐름 — 왼쪽=시작점(브라우저), 오른쪽=DB/외부 API」 — 범례 차례도 같은 방향.
//
// 미니맵 추가 안 함 (FR-07, AC-06-5).
import type { ReactNode } from 'react';

// 클래스 글자는 Tailwind 가 소스에서 찾게 통째로 적는다.
const LEGEND_ITEMS = [
  ['bg-span-browser', 'browser'],
  ['bg-span-server', 'service'],
  ['bg-span-db', 'db'],
  ['bg-span-external', 'external'],
] as const;

export function Legend(): ReactNode {
  return (
    <div className="flex flex-wrap items-center gap-3.5 text-xs text-stone-500">
      {LEGEND_ITEMS.map(([dot, label]) => (
        <span key={label} className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className={`inline-block size-2.5 rounded-full ${dot}`} />
          {label}
        </span>
      ))}
    </div>
  );
}
