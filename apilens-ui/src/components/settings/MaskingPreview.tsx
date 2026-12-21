// Phase R12 (FR-B3, AC-B3-1/2/3) — 마스킹 라이브 프리뷰 (NP-1 / P-R12-1, 설계 §3.2.4).
//
// [R12] D-02 비협상 — "결재용 신뢰 도구". AC-B3-1 verbatim: "POST /v1/masking-rules/preview —
// 샘플 페이로드 + (저장 전 토글 상태가 반영된) 룰 세트 → 마스킹 결과 반환" (비협상).
// 프리뷰 요청 본문에 화면 룰 세트 상태 동봉 — DB persisted 상태 의존 0 (race 원천 차단, UX §5.1).
// 프리뷰 계산은 서버 공유 엔진 (AC-B3-3 — FE 재구현 금지). FE 는 입력 수집/표시만.
//
// 트리거/디바운스 (설계 §2-B3 확정값 — 상수 단일 거주지 lib/constants.ts):
//   진입 즉시 1회 / 토글 200ms / 직접 입력 400ms / 소스 전환·룰 추가·삭제 성공 즉시.
// 취소: 매 요청 직전 prev AbortController.abort() — latest-wins (응답 순서 역전 차단).
// custom 빈 값: 요청 중단 + 결과 비움 (E-05 invalid 요청 사전 회피 — 서버는 최종 거부자).
// 프리뷰는 TanStack 캐시 비대상 — 훅 내 직접 fetch 상태 관리 (UX §9 채택).
//
// [R35 · DD-R35-09 · DD-R35-10 · DD-R35-11 · UXD-R35-28~30] 두 칸 · 수 올리기 · 강조.
//   두 칸 = 원문(밝은 칸) → 결과(어두운 칸) · 높이 320 · 카드 폭 640 아래면 위아래로 쌓음(컨테이너 질의 · 스크립트 0).
//   수 올리기 = 응답마다 onCounts({ key, ruleHits, maskedCount }) · 실패 · 직접 입력 빈 값 · 샘플 바꿈 = onCounts(null).
//     key = 요청을 보낼 때의 룰 상태 키 — 부모가 지금 키와 맞대 countsFresh 를 파생한다(상태로 두지 않음).
//   강조 = masked 를 maskedSpans 로 잘라 <mark> 로 감싼다. 자르기 전에 한 번 더 본다(오름차순 · 안 겹침 ·
//     end <= masked.length) — 하나라도 어기면 글자만 그린다(서버가 끈 것과 같은 꼴). 응답이 낡았거나 도는 중이면 끈다.
//   결과 칸 요소는 갈아 끼우지 않고 내용만 바꾼다(UF-R35-08) — 실패해도 결과 글은 남기고 실패 글을 위에 더한다(LP-07 ③).
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { previewMasking } from '../../api/maskingRules';
import type { MaskedSpan, PreviewResponse, PreviewRuleState, RuleHit } from '../../types/api';
import { PREVIEW_INPUT_DEBOUNCE_MS, PREVIEW_TOGGLE_DEBOUNCE_MS, LIGHT_FOCUS_RING } from '../../lib/constants';
import { BAND_FOCUS_RING } from '../../lib/bandClasses';
import { useOverflowTabStop } from '../../hooks/useOverflowTabStop';

type SampleSource = 'default' | 'custom';

/** [R35 · DD-R35-09] 부모로 올리는 수 묶음. key = 요청을 보낼 때의 룰 상태 키(ruleStatesKeyOf 값). */
export interface PreviewCounts {
  key: string;
  ruleHits: RuleHit[] | null;
  maskedCount: number | null;
}

/** 룰 상태 키 — 프리뷰와 부모가 같은 직렬화를 쓰도록 한 곳에 둔다(countsFresh 맞댐). */
export function ruleStatesKeyOf(ruleStates: PreviewRuleState[]): string {
  return JSON.stringify(ruleStates);
}

interface Props {
  /** 화면의 "현재" 토글 상태 전체 스냅샷 (낙관 반영분 — 부분 diff 아님, 설계 §5.4). */
  ruleStates: PreviewRuleState[];
  /** T-23 dirty: 화면 룰 세트 상태 ≠ 마지막 서버 확인 상태 (UX §5.1 정의). */
  dirty: boolean;
  /** [R35 · DD-R35-09] 응답의 수를 부모로 올린다. null = 모름(실패 · 빈 입력 · 샘플 바꿈). */
  onCounts?: (counts: PreviewCounts | null) => void;
  /** [R35 · UXD-R35-29] 두 칸 바로 아래에 둘 합계 줄(부모가 그림 · 낭독 영역 아님). */
  summary?: ReactNode;
}

/** 칸 공통 — 높이 320 고정 · 세로 굴림(SB-R35-03 · 04). */
const PANE_BASE =
  'h-80 overflow-auto whitespace-pre-wrap break-all rounded-md px-3 py-2.5 font-mono text-xs leading-relaxed';
const LIGHT_PANE = `${PANE_BASE} border-[0.5px] border-stone-200 bg-white text-stone-900 ${LIGHT_FOCUS_RING}`;
const DARK_PANE = `${PANE_BASE} bg-band text-band-fg ${BAND_FOCUS_RING}`;
const MARK_CLASS = 'rounded-[3px] bg-band-accent font-semibold text-band';

/** [R35 · DD-R35-10] 조각 검사 — 오름차순 · 안 겹침 · 0 <= start < end <= length. 어기면 null(강조 끔). */
export function validSpans(spans: MaskedSpan[] | null | undefined, length: number): MaskedSpan[] | null {
  if (!spans || spans.length === 0) return null;
  let previousEnd = 0;
  for (const span of spans) {
    if (!Number.isInteger(span.start) || !Number.isInteger(span.end)) return null;
    if (span.start < previousEnd || span.end <= span.start || span.end > length) return null;
    previousEnd = span.end;
  }
  return spans;
}

function renderMasked(masked: string, spans: MaskedSpan[] | null): ReactNode {
  if (spans === null) return masked;
  const parts: ReactNode[] = [];
  let cursor = 0;
  spans.forEach((span, i) => {
    if (span.start > cursor) parts.push(masked.slice(cursor, span.start));
    parts.push(
      <mark key={i} className={MARK_CLASS}>
        {masked.slice(span.start, span.end)}
      </mark>,
    );
    cursor = span.end;
  });
  if (cursor < masked.length) parts.push(masked.slice(cursor));
  return parts;
}

export function MaskingPreview({ ruleStates, dirty, onCounts, summary }: Props): ReactNode {
  // 샘플 소스/입력 — 전부 useState (URL 키 0건, UX §4). 기본 선택 '기본 샘플'.
  const [sampleSource, setSampleSource] = useState<SampleSource>('default');
  const [customSample, setCustomSample] = useState('');

  // [R35] 응답과 그 응답을 만든 입력 키를 함께 둔다 — 강조는 키가 지금 입력과 같을 때만 켠다.
  const [result, setResult] = useState<{ res: PreviewResponse; inputKey: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  // 최신 onCounts — effect 의존에서 뺀다(부모가 다시 그려져도 요청을 다시 쏘지 않게).
  const onCountsRef = useRef(onCounts);
  onCountsRef.current = onCounts;
  // 직전 트리거 입력 — 어떤 축이 변했는지로 디바운스 ms 를 정한다 (설계 §2-B3 용처별 확정).
  const prevRef = useRef<{
    ruleStatesKey: string;
    idSetKey: string;
    sampleSource: SampleSource;
    customSample: string;
  } | null>(null);

  const originalBoxRef = useRef<HTMLPreElement | null>(null);
  const customInputRef = useRef<HTMLTextAreaElement | null>(null);
  const resultBoxRef = useRef<HTMLPreElement | null>(null);
  // SB-R35-03(기본 샘플 읽기 상자) · SB-R35-04(결과 칸) — 넘칠 때만 탭 정지.
  const originalTabStop = useOverflowTabStop(originalBoxRef, '샘플 원문');
  const resultTabStop = useOverflowTabStop(resultBoxRef, '마스킹 결과');

  // 화면 상태 직렬화 키 — effect 의존성 (배열 identity 대신 내용 기준 비교).
  const ruleStatesKey = ruleStatesKeyOf(ruleStates);
  const idSetKey = JSON.stringify(ruleStates.map((s) => s.ruleId));
  const inputKey = `${ruleStatesKey}\u0000${sampleSource}\u0000${sampleSource === 'custom' ? customSample : ''}`;

  useEffect(() => {
    // custom 빈 값 — 요청 중단 + 결과 비움 (이전 결과 잔류로 인한 오독 방지, UX §3.4.4).
    if (sampleSource === 'custom' && customSample.trim() === '') {
      abortRef.current?.abort();
      prevRef.current = { ruleStatesKey, idSetKey, sampleSource, customSample };
      setResult(null);
      setLoading(false);
      setFailed(false);
      onCountsRef.current?.(null); // [R35 · AC-R35-10-13] 빈 입력 = 수 · 합계 비움
      return;
    }

    // 트리거 축 식별 → 디바운스 ms 결정.
    const prev = prevRef.current;
    let delay = 0; // 진입 즉시 1회 (prev === null)
    if (prev !== null) {
      if (prev.sampleSource !== sampleSource) {
        delay = 0; // 소스 전환 — 즉시
      } else if (prev.customSample !== customSample) {
        delay = PREVIEW_INPUT_DEBOUNCE_MS; // textarea 입력 — 400ms
      } else if (prev.idSetKey !== idSetKey) {
        delay = 0; // 룰 추가/삭제 성공 — 즉시 (목록 invalidate 와 함께)
      } else if (prev.ruleStatesKey !== ruleStatesKey) {
        delay = PREVIEW_TOGGLE_DEBOUNCE_MS; // 토글 — 200ms (연타 시 마지막 상태만)
      } else {
        return; // 입력 무변경 — 재요청 없음
      }
      // [R35 · DVC-R35-17] 샘플이 바뀌면 룰 상태 키로는 낡음을 못 가린다 → 여기서 수를 비운다.
      //   룰 상태만 바뀐 때는 비우지 않는다 — 부모가 key 맞댐(countsFresh)으로 가린다.
      if (prev.sampleSource !== sampleSource || prev.customSample !== customSample) {
        onCountsRef.current?.(null);
      }
    }
    prevRef.current = { ruleStatesKey, idSetKey, sampleSource, customSample };
    const requestInputKey = inputKey;

    const timer = setTimeout(() => {
      // latest-wins: 직전 요청 취소 후 발사 — 응답 순서 역전에도 결과 = 마지막 화면 상태 (NP-1).
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      // ruleStates 는 직렬화 키에서 복원 — effect 의존성 최소화 (내용 동일 보장).
      const states = JSON.parse(ruleStatesKey) as PreviewRuleState[];
      previewMasking(
        {
          sample: sampleSource === 'custom' ? customSample : null, // null = 서버 내장 기본 샘플 (AC-B3-2)
          contentType: 'application/json',
          ruleStates: states, // 저장 전 화면 상태 동봉 (AC-B3-1 비협상)
        },
        controller.signal,
      )
        .then((res) => {
          // [R35 · LP-07 ①] 취소된 요청이 그래도 끝났으면 버린다(열쇠 맞댐과 두 겹).
          //   받는 자리: 이 응답을 버려도 뒤 요청이 결과 · 수를 채운다(취소는 늘 새 요청이 낼 때만 난다).
          if (controller.signal.aborted) return;
          setResult({ res, inputKey: requestInputKey });
          setFailed(false);
          setLoading(false);
          onCountsRef.current?.({
            key: ruleStatesKey,
            ruleHits: res.ruleHits ?? null,
            maskedCount: res.maskedCount ?? null,
          });
        })
        .catch(() => {
          if (controller.signal.aborted) return; // 취소된 요청 — 무시 (latest-wins)
          setFailed(true);
          setLoading(false);
          onCountsRef.current?.(null); // [R35 · AC-R35-10-12] 실패 = 수 · 합계 · 강조 비움
        });
    }, delay);
    return () => clearTimeout(timer);
    // inputKey 는 아래 넷에서 파생된다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ruleStatesKey, idSetKey, sampleSource, customSample]);

  // 마운트 해제 시 잔여 요청 취소.
  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  // [R35 · SB-R35-03 · 04] 샘플 소스를 바꾸면 두 칸을 맨 위로 — 룰만 켜고 끌 때는 보던 자리를 지킨다.
  useEffect(() => {
    if (originalBoxRef.current) originalBoxRef.current.scrollTop = 0;
    if (customInputRef.current) customInputRef.current.scrollTop = 0;
    if (resultBoxRef.current) resultBoxRef.current.scrollTop = 0;
  }, [sampleSource]);

  const segmentClass = (active: boolean): string =>
    active
      ? 'rounded px-3 py-1.5 text-sm font-medium bg-stone-900 text-white'
      : 'rounded px-3 py-1.5 text-sm text-stone-500 hover:text-stone-900';

  const fresh = result !== null && result.inputKey === inputKey && !loading && !failed;
  const spans = fresh ? validSpans(result.res.maskedSpans, result.res.masked.length) : null;

  return (
    <div className="space-y-3">
      {/* T-21 */}
      <h3 className="text-sm font-medium text-stone-900">라이브 프리뷰</h3>

      {/* T-22 — 샘플 소스 세그먼트 (TimeRangeSelector 동형). 그룹 aria-label = UX §7.2 발의 #3 */}
      <div
        role="group"
        aria-label="샘플 소스"
        className="inline-flex rounded-md border border-stone-200 bg-white p-0.5"
      >
        <button
          type="button"
          aria-pressed={sampleSource === 'default'}
          onClick={() => setSampleSource('default')}
          className={segmentClass(sampleSource === 'default')}
        >
          기본 샘플
        </button>
        <button
          type="button"
          aria-pressed={sampleSource === 'custom'}
          onClick={() => setSampleSource('custom')}
          className={segmentClass(sampleSource === 'custom')}
        >
          직접 입력
        </button>
      </div>

      {/* [R35 · UXD-R35-28 · DD-R35-11 ⓖ] 카드 폭 640 판정 = 컨테이너 질의. 아래면 위아래로 쌓고 화살은 아래를 본다. */}
      <div className="@container">
        <div className="grid grid-cols-1 gap-2 @[640px]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] @[640px]:items-center">
          {/* 샘플 원문 — 기본 샘플: read-only pre (응답 sample echo) / 직접 입력: textarea (C-06: 항상 입력 가능) */}
          <div className="min-w-0">
            <p className="mb-1 text-xs font-medium text-stone-500">샘플 원문</p>
            {sampleSource === 'default' ? (
              <pre ref={originalBoxRef} className={LIGHT_PANE} {...originalTabStop}>
                {result?.res.sample ?? ''}
              </pre>
            ) : (
              // 320 은 시작 높이 — 크기 조절은 그대로(UX 보충 SB-R35-03).
              <textarea
                ref={customInputRef}
                value={customSample}
                onChange={(e) => setCustomSample(e.target.value)}
                placeholder="마스킹을 확인할 샘플 페이로드를 붙여넣어 주세요"
                aria-label="직접 입력"
                className={`${LIGHT_PANE} min-h-32 w-full resize-y placeholder:text-stone-400`}
              />
            )}
          </div>

          <span aria-hidden className="justify-self-center text-sm text-stone-500 @[640px]:mt-5">
            <span className="@[640px]:hidden">↓</span>
            <span className="hidden @[640px]:inline">→</span>
          </span>

          {/* T-24 — 결과 라벨 + 박스 (aria-live: 토글 시 갱신 announce · 낭독 영역은 이 하나) */}
          <div className="min-w-0">
            <p className="mb-1 text-xs font-medium text-stone-500">마스킹 결과</p>
            {failed && (
              // T-24 에러 — 재시도는 다음 토글/입력 변경으로 자연 재요청 (E-05/네트워크 공용)
              <p className="mb-1 text-sm text-stone-500">
                프리뷰를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.
              </p>
            )}
            {/* C-06 비고 — 직전 결과 유지 + opacity + aria-busy (깜빡임/레이아웃 점프 0) */}
            <pre
              ref={resultBoxRef}
              aria-live="polite"
              aria-busy={loading || undefined}
              className={loading ? `${DARK_PANE} opacity-60` : DARK_PANE}
              {...resultTabStop}
            >
              {renderMasked(result?.res.masked ?? '', spans)}
            </pre>
          </div>
        </div>
      </div>

      {summary}

      {/* T-23 — dirty 상태에만 노출. 경고색 금지 — 안심시키는 안내문 (UX §3.4.4) */}
      {dirty && (
        <p className="text-xs text-stone-500">저장 전 변경 사항이 프리뷰에 반영되고 있어요.</p>
      )}
    </div>
  );
}
