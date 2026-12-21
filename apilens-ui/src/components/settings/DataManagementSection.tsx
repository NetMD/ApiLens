// 데이터 관리 섹션 — 운영자가 버튼으로 디스크 용량을 즉시 확보하는 수동 정리 UI.
//
// 배경: NAS 운영 앱이 52GB 를 쌓아 디스크가 위험했음 → 운영자가 설정 페이지에서 직접
//   ① 보관 기간 초과분 정리 ② 전체 비우기 두 동작으로 용량을 확보하고 싶어 함.
//
// 패턴 출처 (재발명 0):
//   - 카드 섹션 골격 + useMutation + useToast + stone 팔레트 → RetentionSection.tsx 동형.
//   - 파괴적 확인 모달 → Modal.tsx (AddRuleModal.tsx 사용 전례 — a11y 5종 + initialFocusRef=취소).
//   - 바이트 포맷 → lib/format.ts formatBytes (freedBytes 를 MB/GB 로 표시).
//   - BE 본문 노출 0 원칙 → 에러 시 고정 문구 토스트 (RetentionSection E-01 / AddRuleModal 동일).
//
// 확인 단계 (R35 · DD-R35-12 — 권하는 순서 ① 수신 일시정지 → ② 정리 → ③ 수신 재개 · 강제 아님):
//   지난 데이터 정리 · 최적화 — 제자리 확인 상자(InlineConfirm · 물음 글이 앞 · 첫 초점 = 취소).
//   전체 삭제 — destructive 강조(빨강) + 강한 확인: Modal 로 "정말 모든 로그를 삭제할까요?
//      되돌릴 수 없어요" 노출 후에만 실행 (의도치 않은 Enter 방지 위해 첫 focus = 취소 · 단추는 footer).
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Modal } from '../Modal';
import { InlineConfirm } from '../InlineConfirm';
import { CautionBox } from '../CautionBox';
import { SectionHeading } from '../SectionHeading';
import { LIGHT_FOCUS_RING, SETTINGS_SECTION_IDS } from '../../lib/constants';
import { canReceiveFocus } from '../../hooks/useFocusTrap';
import {
  runRetentionCleanup,
  purgeAllData,
  optimizeDatabase,
  pauseReceiving,
  resumeReceiving,
} from '../../api/maintenance';
import type { MaintenanceResult } from '../../types/api';
import { formatBytes } from '../../lib/format';
import { useToast } from '../useToast';
import { useMaintenanceStatus } from '../../hooks/useMaintenanceStatus';

const SECONDARY_BUTTON = `h-11 shrink-0 rounded-md border border-stone-200 bg-white px-4 text-sm font-medium text-stone-900 hover:bg-stone-50 disabled:opacity-50 ${LIGHT_FOCUS_RING}`;
const PRIMARY_BUTTON = `h-11 rounded-md bg-stone-900 px-4 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50 ${LIGHT_FOCUS_RING}`;
const GROUP_HEADING = 'text-sm font-semibold text-stone-900 focus:outline-3 focus:outline-offset-2 focus:outline-stone-900';

export function DataManagementSection(): ReactNode {
  const queryClient = useQueryClient();
  const toast = useToast();
  // [Phase R15] AC-B2-1 — 현재 일시정지 상태(버튼 라벨·유도 텍스트 분기). 공유 queryKey ['maintenance','status'].
  // [R21/AC-03-1] + 적재 상태 카운터 2종 (MaintenanceStatusView 확장 경유 — BL-07 뷰 병목 해소).
  // [Phase T / R23] AC-06-2/AC-07-1 — 요약 저장 실패 흐름 수 + DB 크기 · 회수 가능한 빈 공간 3종 추가.
  //   ⚠️ 새 세 값은 어떤 disabled 식에도 들어가지 않는다 — 읽기 전용 표시 전용이다(설계 §8.2 비협상).
  // [R28/AC-28-05-10] + [최적화] 권고(밤 정리의 메모리 판정). 이 값도 어떤 disabled 식에도 넣지 않는다 — 막지 않는 안내다(C-09).
  const {
    paused,
    sqliteBusyEncountered,
    sqliteBusyDropped,
    traceSummaryDeferred,
    dbSizeBytes,
    freePageBytes,
    optimizeAdvised,
  } = useMaintenanceStatus();

  // ① cleanup 인라인 확인 단계 노출 여부 (가벼운 확인 — 같은 자리에서 [확인]/[취소]).
  const [confirmingCleanup, setConfirmingCleanup] = useState(false);
  // ② purge 모달 열림 여부 (강한 확인 — 파괴적이라 별도 모달).
  const [purgeModalOpen, setPurgeModalOpen] = useState(false);
  // [Phase K] (US-07) ③ optimize 인라인 확인 단계 노출 여부 (삭제 없음 — cleanup 동형 가벼운 확인).
  const [confirmingOptimize, setConfirmingOptimize] = useState(false);
  // 모달 첫 focus = 취소 버튼 (SH-09 — 의도치 않은 Enter 로 전체 삭제 방지).
  const cancelPurgeRef = useRef<HTMLButtonElement | null>(null);
  // [R35] 초점 자리 — 제자리 확인 상자(연 단추 · 취소) · 묶음 h3(일시정지/재개 성공 뒤 · UF-04).
  const cleanupOpenerRef = useRef<HTMLButtonElement | null>(null);
  const cleanupCancelRef = useRef<HTMLButtonElement | null>(null);
  const optimizeOpenerRef = useRef<HTMLButtonElement | null>(null);
  const optimizeCancelRef = useRef<HTMLButtonElement | null>(null);
  const purgeOpenerRef = useRef<HTMLButtonElement | null>(null);
  const pauseHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const resumeHeadingRef = useRef<HTMLHeadingElement | null>(null);
  // 전체 삭제 실패 → 창이 닫힌다. 닫힐 때는 연 단추가 아직 잠겨 있을 수 있어 「풀린 뒤」 연 단추로 초점을 준다.
  const [purgeFailed, setPurgeFailed] = useState(false);

  // 성공 후 무효화: ['settings'] (마지막 cleanup 시각/보관 설정), ['traces'] (목록), ['services']
  // (24시간 trace 수/health). prefix 매칭이라 ['traces', {...}] / ['services', 'detailed'] 모두 포함.
  // [R28/AC-28-02-8 · DD-28-12] 대시보드의 두 조회 키 ['traces','points',…] · ['traces','list',…] 도 위 접두 아래라 함께 무효다.
  //   무효화는 캐시를 지우지 않는다 — [전체 삭제] 직후 대시보드로 돌아오면 다시 받기 전까지 지운 점이 잠깐 보인다(DD-28-37 · 받아들임).
  // [R28/UXD-28 · AC-28-05-3] ['maintenance','status'] 도 무효화 — [최적화] 성공 뒤 상태를 곧바로 다시 받아 그 응답에서
  //   권고가 사라진다(서버가 성공 갈래에서 거둔 값 · 화면이 먼저 숨기지 않는다). busy · 실패는 서버가 유지한 값을 그대로 읽는다.
  const invalidateAfterMaintenance = (): void => {
    void queryClient.invalidateQueries({ queryKey: ['settings'] });
    void queryClient.invalidateQueries({ queryKey: ['traces'] });
    void queryClient.invalidateQueries({ queryKey: ['services'] });
    void queryClient.invalidateQueries({ queryKey: ['maintenance', 'status'] });
  };

  const cleanup = useMutation({
    mutationFn: () => runRetentionCleanup(),
    onSuccess: (data: MaintenanceResult) => {
      setConfirmingCleanup(false);
      invalidateAfterMaintenance();
      toast.success(
        `지난 데이터를 정리했어요. (trace ${data.deletedTraces}건 삭제, 약 ${formatBytes(data.freedBytes)} 확보)`,
      );
    },
    onError: () => {
      // BE 본문 직접 노출 금지 — 고정 문구 (RetentionSection E-01 동일 원칙).
      setConfirmingCleanup(false);
      toast.error('정리에 실패했어요. 잠시 후 다시 시도해 주세요.');
    },
  });

  const purge = useMutation({
    mutationFn: () => purgeAllData(),
    onSuccess: (data: MaintenanceResult) => {
      setPurgeModalOpen(false);
      invalidateAfterMaintenance();
      toast.success(`모든 로그를 삭제했어요. (약 ${formatBytes(data.freedBytes)} 확보)`);
    },
    onError: () => {
      setPurgeModalOpen(false);
      setPurgeFailed(true);
      toast.error('삭제에 실패했어요. 잠시 후 다시 시도해 주세요.');
    },
  });

  // [Phase K] (US-07, AC-07-1/AC-07-3/AC-07-4/AC-07-5) — optimize: 삭제 없이 전체 VACUUM 으로 조각 회수.
  //   busy 분기 토스트 (설계 §4.5 / planner §7.3 문구):
  //     - busy=true  + freedBytes==0 → 디스크 부족 거부 (T-C08, AC-07-4 — 52GB 사고 직결).
  //     - busy=true  + freedBytes>0  → 전체락 부분 회수 (T-C07, AC-07-3).
  //     - busy=false 또는 부재       → 정상 회수 (T-C06, AC-07-1).
  //   디스크 부족 vs 적재 busy 구분: 둘 다 server 가 busy=true 반환 → freedBytes 로 구분 (설계 §4.5).
  const optimize = useMutation({
    mutationFn: () => optimizeDatabase(),
    onSuccess: (data: MaintenanceResult) => {
      setConfirmingOptimize(false);
      invalidateAfterMaintenance();
      if (data.busy === true) {
        if (data.freedBytes === 0) {
          // T-C08 — 디스크 부족 거부 (실행 전 거부, freedBytes 0).
          toast.error(
            '디스크 여유 공간이 부족해 최적화를 건너뛰었어요. DB 크기 이상의 여유가 필요해요.',
          );
        } else {
          // T-C07 — 전체락 부분 회수.
          toast.error('적재 중이라 일부만 회수됐어요. 저사용 시간대에 다시 시도해 주세요.');
        }
        return;
      }
      // T-C06 — 정상 회수.
      toast.success(`파일 조각을 정리했어요. (약 ${formatBytes(data.freedBytes)} 확보)`);
    },
    onError: () => {
      // BE 본문 직접 노출 금지 — 고정 문구 (RetentionSection E-01 동일 원칙). T-C09.
      setConfirmingOptimize(false);
      toast.error('최적화에 실패했어요. 잠시 후 다시 시도해 주세요.');
    },
  });

  // [Phase R15] AC-B2-1/AC-B2-2 — 수신 일시정지/재개 토글 mutation. paused 로 방향 분기(set 모델).
  //   사용자 명시 비협상 결정(D02 503+Retry-After / D06 정리 미강제). CLAUDE.md '아키텍처 핵심 원칙'.
  //   onError 는 BE 본문 노출 금지 — 고정 문구 토스트(RetentionSection E-01 동일 원칙, T-08).
  const pauseToggle = useMutation({
    mutationFn: () => (paused ? resumeReceiving() : pauseReceiving()),
    onSuccess: () => {
      // [Phase R15] AC-B2-2 — 상태 변경 후 ['maintenance','status'] 무효화 → 배너·배지·Dashboard 즉시 동기화.
      void queryClient.invalidateQueries({ queryKey: ['maintenance', 'status'] });
      // [R35 · UF-04] 누른 단추는 상태가 바뀌면 다른 묶음으로 옮겨 가므로 누른 묶음 h3 로 초점을 둔다.
      (paused ? resumeHeadingRef : pauseHeadingRef).current?.focus();
      // T-06(재개) / T-07(일시정지) — 사용자 자연어 + 존댓말.
      toast.success(
        paused
          ? '수신을 재개했어요.'
          : '수신을 일시정지했어요. 정리가 끝나면 다시 재개해 주세요.',
      );
    },
    // T-08 — BE 본문 노출 금지(고정 문구).
    onError: () => toast.error('상태 변경에 실패했어요. 잠시 후 다시 시도해 주세요.'),
  });

  // [Phase R15] AC-B2-1(§7.1 매트릭스) — 토글 disabled = pauseToggle/cleanup/purge/optimize 중 하나라도 pending.
  const pauseToggleDisabled =
    pauseToggle.isPending || cleanup.isPending || purge.isPending || optimize.isPending;

  // [Phase K] (US-07, C-C01) — optimize 버튼 disabled = 세 동작 중 하나라도 실행 중 (전체락 충돌 회피, planner §8.1).
  const optimizeButtonDisabled = optimize.isPending || cleanup.isPending || purge.isPending;
  // [Phase K] (US-07, planner §8.2) — 역방향 동기화: optimize 실행 중이면 cleanup/purge 도 잠금 (전체락 충돌 회피).
  const cleanupButtonDisabled = cleanup.isPending || optimize.isPending;
  const purgeButtonDisabled = purge.isPending || optimize.isPending;

  // pending 중 닫기/취소 차단 (AddRuleModal handleClose 전례).
  // 받는 자리(S-365): 조건 = 실패 깃발 · 다른 흐름에서 참 아님 · 받음 = 연 단추(잠김 풀린 뒤).
  useEffect(() => {
    if (!purgeFailed || purgeButtonDisabled) return;
    setPurgeFailed(false);
    if (canReceiveFocus(purgeOpenerRef.current)) purgeOpenerRef.current?.focus();
  }, [purgeFailed, purgeButtonDisabled]);

  const handleClosePurgeModal = (): void => {
    if (purge.isPending) return;
    setPurgeModalOpen(false);
  };

  // [R35 · DD-R35-12] 수신 일시정지/재개 단추 — 파일 안 조각 함수 하나. 그리는 자리는 둘(① 또는 ③)이지만
  // 잠금 식 줄은 이 한 줄뿐이다(G-R35-05 = 10 유지 · ⑥ 표). 수신 중이면 ① 에, 멈춰 있으면 ③ 에 그린다.
  // [CM-R35-06] 색은 neutral stone(red 미사용 — 되돌릴 수 있는 일시정지).
  const pauseControl = (
    <button
      type="button"
      onClick={() => pauseToggle.mutate()}
      // [Phase R15] AC-B2-1(§7.1) — pauseToggle/cleanup/purge/optimize 중 하나라도 pending 이면 잠금.
      disabled={pauseToggleDisabled}
      className={SECONDARY_BUTTON}
    >
      {/* T-05(pending) / T-04(재개, paused=true) / T-03(일시정지, paused=false) */}
      {pauseToggle.isPending ? '처리 중…' : paused ? '수신 재개' : '수신 일시정지'}
    </button>
  );

  return (
    <section className="rounded-lg border border-stone-200 bg-white p-6">
      <SectionHeading id={SETTINGS_SECTION_IDS.data}>데이터 관리</SectionHeading>

      <div className="mt-4 space-y-4">
        <p className="text-xs text-stone-500">
          디스크 용량이 부족할 때 여기서 직접 로그를 정리해 용량을 확보할 수 있어요. 삭제한 데이터는
          되돌릴 수 없어요.
        </p>

        {/* [R35 · UX ⓖ] 읽기 전용 두 구획을 넓은 창에서 3:2 로 나란히. 합치지 않는다(R23 비협상 — 도움말이 서로 다름). */}
        <div className="grid gap-4 border-t border-stone-200 pt-4 md:grid-cols-5">
          {/* [R21/AC-03-1] 적재 상태 — SQLITE_BUSY 카운터 2종 + [R23] 요약을 저장하지 못한 흐름 (읽기 전용 — 컨트롤 0).
              단위가 서로 다름을 라벨이 밝힌다 — 횟수 / 청크 수 / 흐름 수(건) (T-15). */}
          <div className="flex flex-col gap-2 md:col-span-3">
            {/* U-41 */}
            <p className="text-sm font-medium text-stone-900">적재 상태</p>
            <dl className="space-y-1">
              <div className="flex items-baseline justify-between gap-4">
                {/* T-15 */}
                <dt className="text-xs text-stone-500">적재 중 잠금 경합 (SQLITE_BUSY)</dt>
                {/* T-17 — 0 은 "(정상)" 병기 (결핍 어휘 금지 — 불변식 12). */}
                <dd className="font-mono text-sm text-stone-900">
                  {sqliteBusyEncountered === 0 ? (
                    <>
                      0회 <span className="font-sans text-xs text-stone-500">(정상)</span>
                    </>
                  ) : (
                    `${sqliteBusyEncountered.toLocaleString()}회`
                  )}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-xs text-stone-500">경합으로 저장하지 못한 청크</dt>
                <dd className="font-mono text-sm text-stone-900">
                  {sqliteBusyDropped === 0 ? (
                    <>
                      0개 <span className="font-sans text-xs text-stone-500">(정상)</span>
                    </>
                  ) : (
                    `${sqliteBusyDropped.toLocaleString()}개`
                  )}
                </dd>
              </div>
              {/* [Phase T / R23] AC-06-2 (T-R23-01/02/03) — 흐름이 통째로 사라진 밤의 거짓 안심을 막는 셋째 줄. */}
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-xs text-stone-500">요약을 저장하지 못한 흐름</dt>
                <dd className="font-mono text-sm text-stone-900">
                  {traceSummaryDeferred === 0 ? (
                    <>
                      0건 <span className="font-sans text-xs text-stone-500">(정상)</span>
                    </>
                  ) : (
                    `${traceSummaryDeferred.toLocaleString()}건`
                  )}
                </dd>
              </div>
            </dl>
            {/* T-16 — 리셋 안내 (1차 출처 = BE MaintenanceStatusResponse javadoc "재시작 시 0"). */}
            <p className="text-xs text-stone-500">
              서버 메모리에만 있는 숫자라 서버를 재시작하면 0부터 다시 세요 — 재시작 후 0 은
              정상이에요. 청크 1개 ≈ 500 span 이에요.
            </p>
          </div>

          {/* [Phase T / R23] AC-07-2 (T-R23-04~08) — 「디스크 사용량」 별도 구획 (DB 파일에서 읽는 값 · 재시작해도 그대로). */}
          <div className="flex flex-col gap-2 md:col-span-2">
            {/* T-R23-04 */}
            <p className="text-sm font-medium text-stone-900">디스크 사용량</p>
            <dl className="space-y-1">
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-xs text-stone-500">DB 크기</dt>
                <dd className="font-mono text-sm text-stone-900">{formatBytes(dbSizeBytes)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-xs text-stone-500">회수 가능한 빈 공간</dt>
                {/* 0 이어도 결함이 아니다 — 결핍 어휘를 붙이지 않는다(2026-08-13 운영 실측). */}
                <dd className="font-mono text-sm text-stone-900">{formatBytes(freePageBytes)}</dd>
              </div>
            </dl>
            {/* T-R23-08 — 이 구획 전용 도움말. */}
            <p className="text-xs text-stone-500">
              DB 파일에서 바로 읽는 값이라 서버를 재시작해도 그대로예요. 빈 공간은 새로 쌓이는
              데이터가 다시 채우기 때문에 낮 동안 줄어들어요 — 0 이어도 정상이에요.
            </p>
          </div>
        </div>

        {/* [R35 · DD-R35-12] 권하는 순서 — 강제가 아니다(D06 정리 미강제 · 사용자 명시 비협상). 어떤 단추도 순서 때문에 잠기지 않는다. */}
        <div className="border-t border-stone-200 pt-4">
          <p className="text-sm font-medium text-stone-900">권하는 순서 — 꼭 지키지 않아도 돼요</p>
          <ol className="mt-3 space-y-4">
            {/* ① 수신 일시정지 — 멈춰 있으면 단추 대신 알약만(재개는 ③ 에서). D03 = neutral amber · 상태 점과 별개. */}
            <li className="rounded-md border border-stone-200 p-4">
              <h3 ref={pauseHeadingRef} tabIndex={-1} className={GROUP_HEADING}>
                ① 수신 일시정지
              </h3>
              <div className="mt-1 flex flex-wrap items-start justify-between gap-4">
                {/* T-11 — 정리 전 일시정지 권유 설명. */}
                <p className="text-xs text-stone-500">
                  정리(최적화·삭제) 전에 수신을 잠시 멈추면 잠금 경합 없이 끝나요.
                </p>
                {paused ? <CautionBox variant="pill">수신 일시정지 중</CautionBox> : pauseControl}
              </div>
            </li>

            {/* ② 정리 — 지난 데이터 정리 → 최적화 → 전체 삭제. 세 동작의 상호 배타(전체락) 식은 그대로. */}
            <li className="rounded-md border border-stone-200 p-4">
              <h3 className={GROUP_HEADING}>② 정리</h3>
              <div className="mt-3 space-y-4">
                {/* 지난 데이터 정리 — cleanup 엔드포인트. 제자리 확인(물음 글이 앞). */}
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-stone-900">지난 데이터 정리</p>
                      <p className="mt-1 text-xs text-stone-500">
                        보관 기간이 지난 trace 를 지금 즉시 삭제해요.
                      </p>
                    </div>
                    {!confirmingCleanup && (
                      <button
                        type="button"
                        ref={cleanupOpenerRef}
                        onClick={() => setConfirmingCleanup(true)}
                        // [Phase K] (US-07, planner §8.2): || optimize.isPending 역동기화 (전체락 충돌 회피).
                        disabled={cleanupButtonDisabled}
                        className={SECONDARY_BUTTON}
                      >
                        지난 데이터 정리
                      </button>
                    )}
                  </div>
                  {confirmingCleanup && (
                    <InlineConfirm
                      question="보관 기간이 지난 trace 를 지금 삭제할까요? 되돌릴 수 없어요."
                      cancelRef={cleanupCancelRef}
                      returnFocusRef={cleanupOpenerRef}
                    >
                      <button
                        type="button"
                        onClick={() => cleanup.mutate()}
                        disabled={cleanupButtonDisabled}
                        className={PRIMARY_BUTTON}
                      >
                        {cleanup.isPending ? '정리 중…' : '확인'}
                      </button>
                      <button
                        type="button"
                        ref={cleanupCancelRef}
                        onClick={() => setConfirmingCleanup(false)}
                        disabled={cleanupButtonDisabled}
                        className={SECONDARY_BUTTON}
                      >
                        취소
                      </button>
                    </InlineConfirm>
                  )}
                </div>

                {/* [Phase K] (US-07, AC-07-1/AC-07-6) 디스크 조각 정리(최적화) — "삭제 없음" 명시(T-C02 — purge 혼동 차단). */}
                <div className="flex flex-col gap-2 border-t border-stone-200 pt-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      {/* T-C01 */}
                      <p className="text-sm font-medium text-stone-900">디스크 조각 정리(최적화)</p>
                      {/* T-C02 */}
                      <p className="mt-1 text-xs text-stone-500">
                        데이터를 삭제하지 않고 파일 조각만 정리해 디스크 크기를 줄여요.
                      </p>
                    </div>
                    {!confirmingOptimize && (
                      <button
                        type="button"
                        ref={optimizeOpenerRef}
                        onClick={() => setConfirmingOptimize(true)}
                        // C-C01 — optimize·cleanup·purge 상호 배타 (planner §8.1).
                        disabled={optimizeButtonDisabled}
                        className={SECONDARY_BUTTON}
                      >
                        {/* T-C03 */}
                        최적화
                      </button>
                    )}
                  </div>
                  {/* [R28/UXD-27 · AC-28-05-10] [최적화] 권고 — 권고가 없으면 상자도 글자도 없다(C-11). 막지 않는 안내(C-09). */}
                  {optimizeAdvised && (
                    <div role="status" data-testid="optimize-advice" className="rounded-md bg-stone-100 px-3 py-2">
                      <p className="text-xs text-stone-900">
                        밤 정리 때 빈 공간이 많이 쌓여 있었어요. 저사용 시간대에 최적화를 실행해 주세요.
                      </p>
                      <p className="mt-1 text-xs text-stone-600">
                        서버를 다시 시작하면 다음 밤 정리 전까지는 이 안내가 나오지 않아요.
                      </p>
                    </div>
                  )}
                  {confirmingOptimize && (
                    // T-C05 — optimize 제자리 확인 물음
                    <InlineConfirm
                      question="데이터는 그대로 두고 파일 조각만 정리할까요? 라이브 적재 중이면 일부만 회수될 수 있어요."
                      cancelRef={optimizeCancelRef}
                      returnFocusRef={optimizeOpenerRef}
                    >
                      <button
                        type="button"
                        onClick={() => optimize.mutate()}
                        // C-C01 — optimize·cleanup·purge 상호 배타 (전체락 충돌 회피, planner §8.1).
                        disabled={optimizeButtonDisabled}
                        className={PRIMARY_BUTTON}
                      >
                        {/* T-C04 */}
                        {optimize.isPending ? '최적화 중…' : '확인'}
                      </button>
                      <button
                        type="button"
                        ref={optimizeCancelRef}
                        onClick={() => setConfirmingOptimize(false)}
                        disabled={optimizeButtonDisabled}
                        className={SECONDARY_BUTTON}
                      >
                        취소
                      </button>
                    </InlineConfirm>
                  )}
                  {/* [Phase R15] AC-B6-1/T-10 — 유도(미강제): 수신 중이면 권유 글만. 단추는 잠그지 않는다(D06). RC-05 stone-500. */}
                  {!paused && (
                    <p className="text-xs text-stone-500">
                      먼저 수신을 일시정지하면 정리가 더 빠르고 안전해요.
                    </p>
                  )}
                </div>

                {/* 전체 삭제 — purge 엔드포인트. destructive 강조 + 창으로 강한 확인. */}
                <div className="flex flex-wrap items-start justify-between gap-4 border-t border-stone-200 pt-4">
                  <div>
                    <p className="text-sm font-medium text-stone-900">전체 삭제</p>
                    {/* [R26/T-R26-25 ⓐ] [전체 삭제] 가 SQL 원문 표까지 비우므로 열거에 그 낱말을 둔다. */}
                    <p className="mt-1 text-xs text-stone-500">
                      모든 로그(trace · span · payload · SQL 원문)를 삭제해요. 되돌릴 수 없어요.
                    </p>
                    {/* [Phase R15] AC-B6-1/T-10 — 유도(미강제). RC-06 stone-500. */}
                    {!paused && (
                      <p className="mt-1 text-xs text-stone-500">
                        먼저 수신을 일시정지하면 정리가 더 빠르고 안전해요.
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    ref={purgeOpenerRef}
                    onClick={() => setPurgeModalOpen(true)}
                    // [Phase K] (US-07, planner §8.2): || optimize.isPending 역동기화 (전체락 충돌 회피).
                    disabled={purgeButtonDisabled}
                    className="h-11 shrink-0 rounded-md bg-[var(--color-status-error)] px-4 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
                  >
                    전체 삭제
                  </button>
                </div>
              </div>
            </li>

            {/* ③ 수신 재개 — 멈춰 있을 때만 단추가 여기 온다. */}
            <li className="rounded-md border border-stone-200 p-4">
              <h3 ref={resumeHeadingRef} tabIndex={-1} className={GROUP_HEADING}>
                ③ 수신 재개
              </h3>
              <div className="mt-1 flex flex-wrap items-start justify-between gap-4">
                {paused && pauseControl}
              </div>
            </li>
          </ol>
        </div>
      </div>

      {/* 전체 삭제 강한 확인 창 — 첫 초점 = 취소 (의도치 않은 Enter 방지). 단추는 footer(R35 · Modal 세 부분). */}
      <Modal
        open={purgeModalOpen}
        onClose={handleClosePurgeModal}
        title="전체 삭제"
        initialFocusRef={cancelPurgeRef}
        footer={
          <>
            <button
              type="button"
              ref={cancelPurgeRef}
              onClick={handleClosePurgeModal}
              disabled={purge.isPending}
              className={SECONDARY_BUTTON}
            >
              취소
            </button>
            <button
              type="button"
              onClick={() => purge.mutate()}
              disabled={purge.isPending}
              className="h-11 rounded-md bg-[var(--color-status-error)] px-4 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {purge.isPending ? '삭제 중…' : '확인'}
            </button>
          </>
        }
      >
        <p>정말 모든 로그를 삭제할까요? 되돌릴 수 없어요.</p>
        {/* [Phase R13] FR-B2 — 대량 purge 는 동기 응답이 수 분 걸릴 수 있어 사용자 안내(텍스트, 컨트롤 0). */}
        <p className="mt-2 text-xs text-stone-500">
          대량 삭제는 수 분 걸릴 수 있어요. 완료될 때까지 창을 닫지 말고 기다려 주세요.
        </p>
      </Modal>
    </section>
  );
}
