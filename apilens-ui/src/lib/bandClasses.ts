// [R34 · 부록 A1.6 · UXD-R34-2~4] 머리띠 조작 조각의 같은 꼴을 한 곳에 — 클래스 글자일 뿐이다.
//   띠 다섯 자리를 공통 조각으로 묶지 않는다(DD-R34-18 — 안쪽 요소가 다르다). 높이 44px(h-11) · 모서리 6px · 초점 고리 2px.

/** 어두운 띠 위 초점 고리(밝은 띠 글자색 · 2px · 2px 띄움). */
export const BAND_FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-band-fg';

/** 조작 조각 바탕 꼴 — 높이 44px · 둥근 모서리 · 테두리. */
export const BAND_CONTROL_BASE = 'inline-flex h-11 items-center rounded-md border';

/** 꺼진 조작 조각. */
export const BAND_CONTROL_OFF = 'border-band-line bg-transparent text-band-fg-muted hover:text-band-fg';

/** 켜진 조작 조각(밝은 알약). */
export const BAND_CONTROL_ON = 'border-band-fg bg-band-fg text-stone-900';
