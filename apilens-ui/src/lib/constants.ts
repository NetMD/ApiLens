// Phase R12 — FE 상수 단일 거주지 (설계 §3.1.7 — 인라인 매직 넘버 금지).
//
// 디바운스 3종은 architect 확정값 (설계 §2-B3 — UX §5.2 권고 채택 확정).
// RETENTION_MIN/MAX 는 서버 SettingsRegistry 와 4표면 동일값 의무 (설계 §2-B1 — SSOT 는 서버):
//   ① 서버 상수 ② 본 파일 ③ T-08 보간 {min}=1,{max}=3650 ④ 경계 테스트 입력.

/** Phase R12 (FR-B1, AC-B1-3): retention.days 하한 — 서버 RETENTION_DAYS_MIN 과 동일값. */
export const RETENTION_MIN = 1;

/** Phase R12 (FR-B1, AC-B1-3): retention.days 상한 — 서버 RETENTION_DAYS_MAX 와 동일값 (architect 확정 3650). */
export const RETENTION_MAX = 3650;

/** Phase R12 (FR-C2, AC-C2-3): 이름 · 주소 검색 input → URL 디바운스 (설계 §2-B3 확정 300ms). */
export const SEARCH_DEBOUNCE_MS = 300;

/** Phase R12 (FR-B3, AC-B3-4): 룰 토글 → 프리뷰 재요청 디바운스 (설계 §2-B3 확정 200ms — 시연 즉답성, 300ms 초과 금지). */
export const PREVIEW_TOGGLE_DEBOUNCE_MS = 200;

/** Phase R12 (FR-B3, AC-B3-2): 직접 입력 textarea → 프리뷰 디바운스 (설계 §2-B3 확정 400ms — 타이핑 과요청 방지). */
export const PREVIEW_INPUT_DEBOUNCE_MS = 400;

/** Phase R12 (FR-C2): 검색어 길이 cap (설계 §6.3 — FE maxLength. BE 는 파라미터 바인딩이라 길이 무해). */
export const OPERATION_QUERY_MAX_LENGTH = 200;

/** [R36/AC-R36-05-1 · 2] 대시보드 목록 — 처음 그리는 줄 수와 「더 보기」 한 번에 늘리는 줄 수(받은 묶음 안에서만 · UXD-R36-11). */
export const LIST_FIRST_ROWS = 10;
export const LIST_STEP = 20;

/**
 * [R35 · DD-R35-18 · CM-R35-16] Services 「상태 기준」 문턱(열림 — DQ-R35-2 기본값 (가) · 숫자를 싣는다).
 * 서버 `TraceQueryRepository` 의 ACTIVE_THRESHOLD_MS · STALE_THRESHOLD_MS 와 같은 값이 여기 한 벌 더 있다 —
 * 기계로 맞대지 않는다(한계). 한쪽만 바꾸면 그쪽 시험만 빨개진다. 비교는 서버가 「이하(<=)」다.
 */
export const HEALTH_ACTIVE_MAX_MS = 300_000;
export const HEALTH_STALE_MAX_MS = 1_800_000;

/** [R35 · UX §7 ⓓ] 기획 안 글자 — 뒤집기 쉽게 한 곳에 둔다. */
export const RULE_DISABLED_LABEL = '꺼짐';
export const registeredServicesLabel = (n: number): string => `등록된 서비스 ${n}개`;

/** [R35 · UXD-R35-02] 밝은 바탕 초점 고리 한 벌 — outline 3px stone-900 + 띄움 2px · focus-visible 에서만. */
export const LIGHT_FOCUS_RING =
  'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-stone-900';

// [R35 · DD-R35-11] 설정 화면 구역 넷의 h2 id — 구역 이동 단추(SettingsSectionNav)와 각 구역이 같은 값을 쓴다.
export const SETTINGS_SECTION_IDS = {
  apiKey: 'settings-api-key',
  retention: 'settings-retention',
  data: 'settings-data',
  masking: 'settings-masking',
} as const;
