// Phase R12 (FR-C1/C2, AC-C1-2/AC-C2-3) — Dashboard TraceList 상단 필터 바 (UX §3.5).
//
// [R12] D-03 비협상 — 걸린 시간(duration) 필터는 두지 않는다.
// [Phase R36] AC-R36-03-1/AC-R36-04-1/AC-R36-06-1 — 두 무리로 나눈다: 거름(상태 · 들어온 요청만) / 찾기와 보기(검색 · 표시 방식).
//   사용자 명시 결정(UD-R36-1 · UD-R36-2 · UQ-R36-3 · 비협상). CLAUDE.md 「UI 디자인 철학」 그대로. 좁은 창에서는 무리째 아랫줄로 내려간다.
// AC-C1-2 verbatim: "Dashboard TraceList 상단 세그먼트 (전체/OK/ERROR) — '에러만 보기' 1차 시나리오.
// BE param·FE 타입 기존재 (G-20) — Dashboard 가 값을 넘기기만."
//
// 구성:
//   - status 세그먼트 (T-28 전체/OK/ERROR) — TimeRangeSelector 동형 (role="group" + aria-pressed).
//     ERROR 활성에 적색 미사용 — 기존 세그먼트와 동일한 중성 활성색 (UX §3.5 색 과잉 회피).
//   - 이름 또는 주소 검색 input — 디바운스 300ms (SEARCH_DEBOUNCE_MS) + IME compositionend 후
//     시작 (NP-3 — 조합 중 URL 미갱신) + maxLength 200 + 클리어 × 버튼 (UX §7.2 발의 #2).
//   - LIKE escape 는 BE 단일 책임 (E-07) — FE 에서 이스케이프 금지 (이중 처리 방지, UX §8.4).
//
// 노출 조건은 Dashboard 가 결정 (service !== null — 로딩/에러/0건 분기에서도 유지, 필터 해제 경로 보장).
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { StatusFilter } from '../hooks/useDashboardState';
import { LIGHT_FOCUS_RING, OPERATION_QUERY_MAX_LENGTH, SEARCH_DEBOUNCE_MS } from '../lib/constants';
import type { DisplayMode } from '../lib/displayMode';
import { SwitchControl } from './SwitchControl';

interface Props {
  status: StatusFilter | null;
  q: string;
  /** [R36] 들어온 요청만(주소 줄 `inbound=true`). */
  inboundOnly: boolean;
  /** [R36] 줄을 주소로 볼지 이름으로 볼지 — 조회 조건이 아니다. */
  displayMode: DisplayMode;
  onStatusChange: (next: StatusFilter | null) => void;
  onQChange: (next: string) => void;
  onInboundOnlyChange: (next: boolean) => void;
  onDisplayModeChange: (next: DisplayMode) => void;
}

/** T-28 세그먼트 옵션 — 전체 = null (키 부재), OK/ERROR 는 데이터 값 표기 톤. */
const STATUS_OPTIONS: ReadonlyArray<{ value: StatusFilter | null; label: string }> = [
  { value: null, label: '전체' },
  { value: 'OK', label: 'OK' },
  { value: 'ERROR', label: 'ERROR' },
];

const DISPLAY_OPTIONS: ReadonlyArray<{ value: DisplayMode; label: string }> = [
  { value: 'address', label: '주소' },
  { value: 'name', label: '이름' },
];

/** 세그먼트 한 칸 — 상태 거름과 표시 방식이 같은 꼴이다. */
const SEGMENT_ON = 'rounded px-3 py-1.5 text-sm font-medium bg-stone-900 text-white';
const SEGMENT_OFF = 'rounded px-3 py-1.5 text-sm text-stone-500 hover:text-stone-900';

/** 「들어온 요청만」 글과 스위치를 잇는 id — 필터 바는 화면에 하나뿐이다. */
const INBOUND_SWITCH_ID = 'filter-inbound-only';

export function TraceFilterBar({
  status,
  q,
  inboundOnly,
  displayMode,
  onStatusChange,
  onQChange,
  onInboundOnlyChange,
  onDisplayModeChange,
}: Props): ReactNode {
  // 검색 input 로컬 상태 — 디바운스 전 중간값은 URL 미반영 (NP-3).
  const [input, setInput] = useState(q);
  // IME 조합 중 플래그 — 조합 중 URL 갱신 금지, compositionend 후 디바운스 시작 (NP-3 한글 필수 처리).
  const [composing, setComposing] = useState(false);
  // 마지막으로 본 훅이 URL 에 push 한 값 — 외부 변경(뒤로가기/링크 진입)과 자기 echo 구분.
  const lastPushedRef = useRef(q);

  // URL → input 역방향 동기 (뒤로가기/공유 링크 복원). 자기 push echo 는 무시 — 타이핑 역행 방지.
  useEffect(() => {
    if (q !== lastPushedRef.current) {
      lastPushedRef.current = q;
      setInput(q);
    }
  }, [q]);

  // 디바운스: input 변경 후 SEARCH_DEBOUNCE_MS 경과 시 URL push. 조합 중에는 시작하지 않음.
  useEffect(() => {
    if (composing) return;
    const timer = setTimeout(() => {
      // trim 후 '' → 키 제거 (setQ 내부에서 처리 — AC-C2-3).
      const next = input.trim() === '' ? '' : input;
      if (next !== lastPushedRef.current) {
        lastPushedRef.current = next;
        onQChange(next);
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [input, composing, onQChange]);

  const clearSearch = (): void => {
    setInput('');
    lastPushedRef.current = '';
    onQChange(''); // 클리어는 즉시 반영 (디바운스 없음 — UX §7.2 발의 #2)
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3">
        {/* status 세그먼트 — TimeRangeSelector 동형. 그룹 aria-label = UX §7.2 발의 #3 'Status filter'. */}
        <div
          role="group"
          aria-label="Status filter"
          className="inline-flex rounded-md border border-stone-200 bg-white p-0.5"
        >
          {STATUS_OPTIONS.map((opt) => (
            <button
              key={opt.label}
              type="button"
              aria-pressed={opt.value === status}
              onClick={() => onStatusChange(opt.value)}
              className={opt.value === status ? SEGMENT_ON : SEGMENT_OFF}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div className="inline-flex items-center gap-2">
          <label htmlFor={INBOUND_SWITCH_ID} className="text-sm font-medium text-stone-900">
            들어온 요청만
          </label>
          <SwitchControl id={INBOUND_SWITCH_ID} checked={inboundOnly} onChange={onInboundOnlyChange} />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {/* 이름 또는 주소 검색 input — placeholder + aria-label (발의 #3, placeholder 단독 금지). */}
        <div className="relative">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onCompositionStart={() => setComposing(true)}
            onCompositionEnd={(e) => {
              // 조합 확정 후 디바운스 시작 — 확정 문자열로 input 동기.
              setComposing(false);
              setInput(e.currentTarget.value);
            }}
            maxLength={OPERATION_QUERY_MAX_LENGTH}
            placeholder="이름 또는 주소로 검색 — 예: /api/orders/{id}"
            aria-label="이름 또는 주소로 검색"
            className="w-96 max-w-full rounded-md border border-stone-200 bg-white px-3 py-1.5 pr-8 text-sm text-stone-900 placeholder:text-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-900"
          />
          {input !== '' && (
            <button
              type="button"
              onClick={clearSearch}
              aria-label="검색어 지우기"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded px-1 text-sm text-stone-400 hover:text-stone-900"
            >
              ×
            </button>
          )}
        </div>
        <div
          role="group"
          aria-label="표시 방식"
          className="inline-flex rounded-md border border-stone-200 bg-white p-0.5"
        >
          {DISPLAY_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              aria-pressed={opt.value === displayMode}
              onClick={() => onDisplayModeChange(opt.value)}
              className={`${opt.value === displayMode ? SEGMENT_ON : SEGMENT_OFF} ${LIGHT_FOCUS_RING}`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
