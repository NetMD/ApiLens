// [Phase H] U2 — Active services 페이지 (/services).
//
// 사용자 명시 비협상 결정:
//   D-03: healthStatus 시간 기반 (5분/30분) — server-side single source
//   D-05: services row 만 제거, trace 데이터 보존 (cascade 금지)
//   W-01: lastSeenAt 단일화 (lastSeen 제거)
//   SH-03: healthStatus emoji 직접 사용 금지 — CSS dot 사용
//   SH-06: row 클릭 → search 보존 + service 만 덮어쓰기 (R3 회귀 차단)
//   SH-10: row link `to.search` 계산 — 기존 search 보존
//   SH-13: queryKey 에 시간 변수 박지 말 것
//   SH-18: 색 + 한글 라벨 + aria-label 3중 (색만으로 표현 금지)
//   SH-19: [삭제] 버튼 event.stopPropagation() — row link 흡수 차단
//
// [Phase R19] AC-01-4 / AC-08-3 — agent 버전 컬럼 + [계측 분석] 액션 + 같은 경로 안 화면 전환.
//   · agent 버전 컬럼은 좁은 화면에서도 **숨기지 않는다**. 값 없음(—) 자체가 뜻을 갖는 컬럼이라
//     (= 아직 agent 를 다시 시작하지 않았다) 숨기면 "값이 없는 것" 과 "숨겨진 것" 을 구분할 수 없다.
//     그래서 컬럼 은닉 대신 표 컨테이너의 넘침 처리를 가로 스크롤로 바꿨다.
//   · 분석 화면은 신규 라우트가 아니라 `?analyze={서비스이름}` 검색 파라미터로 같은 경로 안에서
//     바꾼다 (App.tsx / BrandNav.tsx / WebMvcConfig.java diff 0).
//   사용자 명시 비협상 결정 (D-6 라우트·메뉴 신설 금지 / D-13 차단하지 않는다).
//   CLAUDE.md 'UI 디자인 철학' — 운영자는 "흐름과 끊긴 지점"이 궁금하다. 값 없음도 정보다.
// [R21/AC-02] + 원격 계측 설정 화면 진입 — `?config={서비스이름}` (?analyze= 완전 동형).
//   작업 셀 = [계측 분석] [계측 설정] [삭제] — 되돌릴 수 없는 [삭제] 는 오른쪽 끝 유지, 새 버튼은
//   그 안쪽 (R19 배치 원칙 계승). [R35 · CM-R35-17] 이 차례(되돌릴 수 없는 [삭제] 는 오른쪽 끝)는 v0.12.0 에도 그대로다. 두 파라미터 동시 존재(수기 URL) 시 analyze 우선 — 기존 분기
//   코드가 먼저 평가돼 자동 성립 (UX §2.4 — 기존 동작 보존, 회귀 0).
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { searchAcrossRoutes } from '../lib/routeSearch';
import { deleteService, listServicesDetailed } from '../api/services';
import type { HealthStatus, ServiceInfo } from '../types/api';
import { StatusGlyph } from '../components/StatusGlyph';
import { CautionBox } from '../components/CautionBox';
import { canReceiveFocus } from '../hooks/useFocusTrap';
import {
  HEALTH_ACTIVE_MAX_MS,
  HEALTH_STALE_MAX_MS,
  LIGHT_FOCUS_RING,
  registeredServicesLabel,
} from '../lib/constants';
import { InstrumentAnalysis } from '../components/instrument/InstrumentAnalysis';
import { InstrumentConfigPanel } from '../components/instrument/InstrumentConfigPanel';
import { useSearchPreservingNavigate } from '../hooks/useSearchPreservingNavigate';
import { useMaintenanceStatus } from '../hooks/useMaintenanceStatus';
import { NavHeader } from '../components/NavHeader';
import { ErrorState } from '../components/ErrorState';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { Modal } from '../components/Modal';
import { useToast } from '../components/useToast';
import { formatHms } from '../lib/time';

export function ActiveServices(): ReactNode {
  const [searchParams] = useSearchParams();
  const search = searchAcrossRoutes(searchParams);
  const nav = useSearchPreservingNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  // [Phase R15] AC-B4-1 — 전역 일시정지 배지(h1 우측 inline). 공유 queryKey ['maintenance','status'] (health dot 별개).
  const { paused } = useMaintenanceStatus();

  // [R10] AC-06-6 / AC-06-7 / AC-06-8 (D-H10-04 비협상 — auto-refetch 강화).
  // SH-13 정합 — queryKey 정적 ['services', 'detailed'] 보존 (시간 변수 박지 말 것).
  // staleTime: 0 + refetchOnWindowFocus: true → 탭 복귀 시 즉시 갱신 (V-USER-R10-04 sign-off).
  // refetchIntervalInBackground 미명시 → default false 유지 (background 트래픽 절약, D-H10-04 verbatim).
  // 회귀 가드 grep (반대): background polling 명시 옵션 0 hit / queryKey:.*Date\.now 0 hit
  const servicesQuery = useQuery({
    queryKey: ['services', 'detailed'],
    queryFn: ({ signal }) => listServicesDetailed(signal),
    staleTime: 0,                       // [R10] AC-06-7 — focus refetch 무조건 동작 (30_000 → 0)
    refetchInterval: 30_000,            // [R10] 유지 — 활성 탭 30초 polling
    refetchOnWindowFocus: true,         // [R10] AC-06-6 — 탭 복귀 시 즉시 갱신 (false → true)
    retry: 1,
  });

  // 삭제 confirm 모달 상태.
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const deleteCancelRef = useRef<HTMLButtonElement | null>(null);
  // [R35 · DD-R35-15 · UF-R35-03] 삭제 뒤 초점 — 받을 행 이름은 창 안 [삭제] 를 누를 때 정한다(정정 DVS-R35-9).
  //   다음 행 → 앞 행 → 없으면 h1. 실패 · 창 취소 때 비운다. 창이 닫힐 때 Modal 이 returnFocusRef 로 옮긴다.
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const rowRefs = useRef<Map<string, HTMLTableRowElement>>(new Map());
  const receiveNameRef = useRef<string | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const deleteFailedRef = useRef(false);
  // [R35 · UF-R35-02 · 정정 DVS-R35-10] 표 안에 초점이 있었는가 — 래퍼 onFocus · onBlur 깃발.
  const focusInTableRef = useRef(false);
  // [R35 · DD-R35-17 · SB-R35-09] 본문 그릇 — 목록 ↔ 분석 · 설정을 오갈 때만 맨 위로.
  const mainRef = useRef<HTMLElement | null>(null);

  // [Phase R19] 목록 ↔ 계측 분석 전환. 주소에 이름이 있으면 분석 화면을 그린다.
  // 값이 없으면 기존 목록 그대로 (신규 라우트 0 — 이 파라미터는 route 를 넘을 때 자동으로 떨어진다).
  const analyzeName = searchParams.get('analyze');
  // [R21/AC-02] 목록 ↔ 계측 설정 전환 — ?config= (analyze 동형). analyze 분기가 먼저 평가되므로
  // 동시 존재 시 analyze 우선이 기존 코드 순서로 자동 성립 (UX §2.4).
  const configName = searchParams.get('config');
  // 복귀 시 눌렀던 행의 그 버튼으로 포커스를 되돌리기 위한 등록부.
  // [R21] analyze 전용 → 키를 `{종류}:{이름}` 으로 확장해 [계측 설정] 버튼도 같은 등록부를 쓴다
  // (설계 §2.1 dev 재량 — Map 신설 대신 키 확장: 상태 1개가 단순).
  const actionButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const [pendingFocus, setPendingFocus] = useState<string | null>(null);

  const registerActionButton = useCallback(
    (key: string, el: HTMLButtonElement | null): void => {
      if (el === null) actionButtonRefs.current.delete(key);
      else actionButtonRefs.current.set(key, el);
    },
    [],
  );

  // [R35 · LP-R35-15] 차례 = scrollTop = 0 먼저(레이아웃 효과) → 아래 효과가 단추에 focus()(기본 굴림으로 시야 안).
  const viewKind = analyzeName !== null ? 'analyze' : configName !== null ? 'config' : 'list';
  useLayoutEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [viewKind]);

  useEffect(() => {
    // 목록으로 돌아온 뒤(두 파라미터 모두 부재)에만 복원한다.
    if (pendingFocus === null || analyzeName !== null || configName !== null) return;
    actionButtonRefs.current.get(pendingFocus)?.focus();
    setPendingFocus(null);
  }, [pendingFocus, analyzeName, configName]);

  // D-05 비협상: services row 만 제거, trace 데이터 보존.
  const deleteMutation = useMutation({
    mutationFn: async (name: string) => deleteService(name),
    onSuccess: async (_data, name) => {
      // 30초 refetch 즉시 트리거.
      await queryClient.invalidateQueries({ queryKey: ['services'] });
      await queryClient.invalidateQueries({ queryKey: ['services', 'detailed'] });
      toast.success(`${name} 을 삭제했어요`);
      // 목록이 다시 그려진 뒤라 받을 행이 문서에 있다 — 없으면 h1(공통 규칙 ⓐ 는 Modal 쪽이 본다).
      const receive = receiveNameRef.current;
      returnFocusRef.current = (receive !== null ? rowRefs.current.get(receive) : undefined) ?? headingRef.current;
      receiveNameRef.current = null;
      setDeleteTarget(null);
    },
    onError: () => {
      receiveNameRef.current = null;
      deleteFailedRef.current = true;
      toast.error('삭제 실패 — 잠시 후 다시 시도해 주세요');
    },
  });

  // [R35 · 정정 DVS-R35-9 · 2 ⓒ] 삭제 실패 = 창이 남는다 → 잠금이 풀린 렌더에서 창 [취소] 로 되돌린다.
  useEffect(() => {
    if (deleteMutation.isPending || !deleteFailedRef.current) return;
    deleteFailedRef.current = false;
    const active = document.activeElement;
    const cancel = deleteCancelRef.current;
    if ((active === document.body || active === null) && canReceiveFocus(cancel)) cancel.focus();
  }, [deleteMutation.isPending]);

  /** 창 안 [삭제] — 받을 행(다음 → 앞 → h1)을 이때 정한다. */
  const confirmDelete = (name: string): void => {
    const names = (servicesQuery.data?.services ?? []).map((s) => s.name);
    const idx = names.indexOf(name);
    receiveNameRef.current = names[idx + 1] ?? (idx > 0 ? (names[idx - 1] ?? null) : null);
    returnFocusRef.current = null;
    deleteMutation.mutate(name);
  };

  const registerRow = useCallback((name: string, el: HTMLTableRowElement | null): void => {
    if (el === null) rowRefs.current.delete(name);
    else rowRefs.current.set(name, el);
  }, []);

  const services = servicesQuery.data?.services ?? [];

  // [R35 · UF-R35-02 · LP-R35-02 · 정정 DVS-R35-11] 30초 갱신 · 실패 통째 교체 · 마지막 서비스 삭제로 초점이 놓인 행이
  //   문서에서 빠지면 h1. 표 안에 있었고(깃발) 지금 body 일 때만 — 다른 자리로 간 사용자 초점은 빼앗지 않는다.
  useEffect(() => {
    if (!focusInTableRef.current) return;
    const active = document.activeElement;
    if (active === document.body || active === null) {
      focusInTableRef.current = false;
      headingRef.current?.focus();
    }
  }, [servicesQuery.data, servicesQuery.isError]);

  // [R35 · AC-R35-04-1 · UXD-R35-11 · 12] 개수 넷 — 표와 같은 응답에서만 낸다(응답 전 · 실패 때는 그리지 않는다).
  const counts: Record<HealthStatus, number> = { active: 0, stale: 0, inactive: 0, never: 0 };
  services.forEach((svc) => {
    counts[svc.healthStatus] += 1;
  });
  const showCounts = servicesQuery.isSuccess;

  const renderBody = (): ReactNode => {
    if (servicesQuery.isLoading) {
      return <LoadingSkeleton variant="list" />;
    }
    if (servicesQuery.isError) {
      return (
        <ErrorState
          error={servicesQuery.error}
          onRetry={() => void servicesQuery.refetch()}
        />
      );
    }
    if (services.length === 0) {
      // [R35 · UXD-R35-11 · AC-R35-04-7] 0개면 개수 넷(전부 0)은 위에 그대로 두고 이 아래에 빈 상태를 둔다.
      return (
        <div
          role="status"
          className="flex h-full min-h-40 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-stone-200 bg-stone-50 p-8 text-center"
        >
          <p className="text-base font-medium text-stone-900">
            아직 등록된 service 가 없어요
          </p>
          <p className="text-sm text-stone-500">
            우상단 [+ Add service] 로 wizard 를 시작해 주세요
          </p>
        </div>
      );
    }
    return (
      <>
        {/* [Phase R19] 넘침 처리 = 가로 스크롤. 좁은 폭에서 오른쪽이 조용히 잘려 작업 버튼이
            사라지던 것을 막는다(컬럼 은닉 0).
            [R35 · SB-R35-01 · CM-R35-07 · 정정 DVC-R35-02] 그릇 탭 정지 계보 = R19 에 항상 탭 정지 → v0.12.0 에 걷음.
            안에 초점 받는 행 · 단추가 있어 그것에 초점이 가면 브라우저가 그 칸이 보이게 굴린다. */}
        <div
          className="overflow-x-auto rounded-lg border border-stone-200 bg-white"
          onFocus={() => {
            focusInTableRef.current = true;
          }}
          onBlur={(e) => {
            if (e.relatedTarget !== null && !e.currentTarget.contains(e.relatedTarget as Node)) {
              focusInTableRef.current = false;
            }
          }}
        >
          {/* [Phase R19] min-w 는 컬럼 6개 + 작업 버튼이 눌릴 수 있는 최소 폭이다.
              760px 로 잡았더니 좁은 창에서 가로 스크롤이 생기기 전에 컬럼만 압축돼
              버튼에 닿지 못했다(릴리스 전 사용자 확인에서 발견). 값을 줄이지 말 것.
              [R21/AC-02] 작업 버튼 2개 → 3개([계측 설정] 추가) + 버전 컬럼 헤더 연장
              ("(마지막 확인 시점)") 분량으로 920 → 1000 **상향** (축소 금지 봉인 — NFR-06.
              산정: [계측 설정] 버튼 ≈ 64px + gap 4px + 헤더 연장 여유. 좁은 창 동작은 V-07 육안). */}
          <table className="w-full min-w-[1000px] text-left">
            <thead className="bg-stone-50">
              <tr className="text-xs font-medium text-stone-500">
                <th className="px-4 py-2">상태</th>
                <th className="px-4 py-2">Service</th>
                {/* [Phase R19] T-01 — 서비스 정체성 정보끼리 붙인다 (Service 바로 오른쪽).
                    [R21/AC-07-1] T-23 — "지금 버전" 이라고 단정하지 않는 라벨 (R-U3 확정 라벨). */}
                <th className="px-4 py-2">agent 버전 (마지막 확인 시점)</th>
                <th className="px-4 py-2">마지막 trace</th>
                {/* Phase R12 (FR-A3, AC-A3-3): traceCount 의미 변경 "누적 전수" → "최근 24h" 동기 라벨 (설계 §1.2 footprint ①) */}
                <th className="px-4 py-2 text-right">Trace 수 (24h)</th>
                <th className="px-4 py-2 text-right">작업</th>
              </tr>
            </thead>
            <tbody>
              {services.map((svc) => (
                <ServiceRow
                  key={svc.name}
                  svc={svc}
                  searchString={search}
                  deleting={deleteMutation.isPending && deleteTarget === svc.name}
                  onDeleteClick={(name) => setDeleteTarget(name)}
                  onRowClick={(name) => nav('/', { search: { service: name } })}
                  onAnalyzeClick={(name) => nav('/services', { search: { analyze: name } })}
                  onConfigClick={(name) => nav('/services', { search: { config: name } })}
                  registerActionButton={registerActionButton}
                  registerRow={registerRow}
                />
              ))}
            </tbody>
          </table>
        </div>
        {/* [R35 · UXD-R35-14 · AC-R35-04-3 · DD-R35-18] 「상태 기준」(열림 — DQ-R35-2 기본값 (가) · 숫자는 lib/constants 상수에서 만든다). */}
        <HealthLegend />
        {/* [Phase R19] T-53 · T-54 — 표 컨테이너 **바깥**에 둔다. 안에 넣으면 가로 스크롤을 따라
            움직여서 정작 못 읽는다. 툴팁이 아닌 이유: 값이 왜 비었는지는 모든 운영자가 한 번은
            읽어야 하는 설명이라 마우스를 올려야 보이는 자리에 숨기면 안 된다. */}
        <div className="space-y-1 text-xs text-stone-500">
          {/* [R21/AC-07-1] T-23 — 첫 단락 정직화 (확정 라벨 "마지막 확인 시점의 버전" 이 본문에
              그대로 실린다). 둘째 단락("제품 버전과 다를 수 있어요")은 유지 (UX §4.1-A3). */}
          <p>
            여기 보이는 값은 마지막 확인 시점의 버전이에요 — 지금 도는 버전이라고 단정하지 않아요.
            값이 비어 있으면(—) agent 를 다시 시작할 때 확인돼요.
          </p>
          <p>
            여기 보이는 버전은 각 서비스에 붙은 agent 의 버전이에요. 왼쪽 위에 보이는 제품 버전과 다를
            수 있어요.
          </p>
        </div>
      </>
    );
  };

  /** [Phase R19] 분석 화면 — 주소의 서비스가 목록에 없으면 돌아가는 길을 준다(E-13). */
  const renderAnalyze = (name: string): ReactNode => {
    if (servicesQuery.isLoading) {
      return <LoadingSkeleton variant="list" />;
    }
    if (servicesQuery.isError) {
      return (
        <ErrorState error={servicesQuery.error} onRetry={() => void servicesQuery.refetch()} />
      );
    }
    const target = services.find((svc) => svc.name === name);
    if (target === undefined) {
      return (
        <div
          role="alert"
          className="flex min-h-40 flex-col items-center justify-center gap-3 rounded-lg border border-stone-200 bg-stone-50 p-8 text-center"
        >
          {/* T-68 */}
          <p className="text-sm text-stone-500">그 서비스를 찾을 수 없어요. 목록으로 돌아가 주세요.</p>
          <button
            type="button"
            onClick={() => nav('/services')}
            className="rounded border border-stone-200 bg-white px-3 py-1.5 text-sm text-stone-900 hover:bg-stone-50"
          >
            ← Services 목록
          </button>
        </div>
      );
    }
    return (
      <InstrumentAnalysis
        service={target}
        onBack={() => {
          nav('/services'); // analyze 는 route-local 키라 자동으로 떨어진다.
          setPendingFocus(`analyze:${name}`); // 눌렀던 행의 [계측 분석] 버튼으로 포커스 복원.
        }}
      />
    );
  };

  /** [R21/AC-02] 설정 화면 — renderAnalyze 전례 동형 (상태 D: 주소의 서비스가 목록에 없으면
   *  돌아가는 길을 준다 — 폼 미표시). */
  const renderConfig = (name: string): ReactNode => {
    if (servicesQuery.isLoading) {
      return <LoadingSkeleton variant="list" />;
    }
    if (servicesQuery.isError) {
      return (
        <ErrorState error={servicesQuery.error} onRetry={() => void servicesQuery.refetch()} />
      );
    }
    const target = services.find((svc) => svc.name === name);
    if (target === undefined) {
      return (
        <div
          role="alert"
          className="flex min-h-40 flex-col items-center justify-center gap-3 rounded-lg border border-stone-200 bg-stone-50 p-8 text-center"
        >
          {/* U-33 (기존 T-68 재사용) */}
          <p className="text-sm text-stone-500">그 서비스를 찾을 수 없어요. 목록으로 돌아가 주세요.</p>
          <button
            type="button"
            onClick={() => nav('/services')}
            className="rounded border border-stone-200 bg-white px-3 py-1.5 text-sm text-stone-900 hover:bg-stone-50"
          >
            ← Services 목록
          </button>
        </div>
      );
    }
    return (
      <InstrumentConfigPanel
        key={name} // 서비스 전환 시 폼 리셋 (설계 §2.2)
        service={target}
        onBack={() => {
          nav('/services'); // config 는 route-local 키라 자동으로 떨어진다.
          setPendingFocus(`config:${name}`); // 눌렀던 행의 [계측 설정] 버튼으로 포커스 복원.
        }}
      />
    );
  };

  return (
    <div className="flex h-full flex-col bg-stone-50">
      {/* Phase R12 (FR-B4, AC-B4-1): SimpleNavHeader 중복 제거 → NavHeader 공통 (UX-G-01 / 설계 §3.2.1). */}
      <NavHeader />

      <main ref={mainRef} className="flex-1 overflow-auto px-6 py-6">
        {/* [Phase R19] 분석 화면도 목록과 같은 폭(max-w-5xl)을 쓴다 — 같은 경로 안 화면 전환이라 감각이 이어져야 한다. */}
        <div className="mx-auto max-w-5xl space-y-4">
          {analyzeName !== null ? (
            // 동시 존재(수기 URL) 시 analyze 우선 — 기존 분기가 먼저 평가 (UX §2.4 회귀 0).
            renderAnalyze(analyzeName)
          ) : configName !== null ? (
            renderConfig(configName)
          ) : (
            <>
              {/* [R35 · UXD-R35-11 · AC-R35-04-2] 제목 위 한 줄 — 표와 같은 응답에서만(응답 전 · 실패 때 안 그림). */}
              {showCounts && (
                <p className="text-[13px] text-stone-500">{registeredServicesLabel(services.length)}</p>
              )}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {/* [R35 · UF-R35-02 · 03] h1 이 늦은 초점의 마지막 받을 자리 — tabIndex={-1} 은 새 속성이다. */}
                  <h1
                    ref={headingRef}
                    tabIndex={-1}
                    className="rounded-sm text-lg font-medium text-stone-900 focus:outline-3 focus:outline-offset-2 focus:outline-stone-900"
                  >
                    Services
                  </h1>
                  {/* [Phase R15] AC-B4-1/T-02 — 전역 일시정지 배지(health dot 별개). 사용자 명시 비협상 결정(D03). CLAUDE.md 'UI 디자인 철학'.
                      [R35 · CM-R35-08 · UXD-R35-10] 색 = 「주의」 한 벌(caution 토큰 · neutral amber 계열) + 멈춤 그림말 — 빨강 아님 · 상태 선 + 역 모양 아님(D03 두 조건). */}
                  {paused && <CautionBox variant="pill">수신 일시정지 중</CautionBox>}
                </div>
                {/* [+ Add service] 버튼 — search 보존 (SH-06) */}
                <Link
                  to={{ pathname: '/setup', search }}
                  className={`inline-flex h-11 items-center rounded-md border border-stone-300 bg-white px-4 text-sm text-stone-900 hover:bg-stone-50 ${LIGHT_FOCUS_RING}`}
                >
                  + Add service
                </Link>
              </div>
              {showCounts && (
                <ul
                  aria-label="상태별 서비스 수"
                  className="flex flex-wrap gap-x-8 gap-y-2 rounded-lg border border-stone-200 bg-white px-5 py-3"
                >
                  {(['active', 'stale', 'inactive', 'never'] as const).map((st) => (
                    <li key={st} className="flex items-center gap-2 text-[13px]">
                      <StatusGlyph status={st} variant="legend" />
                      <span className="font-mono text-xl font-semibold text-stone-900">{counts[st]}</span>
                    </li>
                  ))}
                </ul>
              )}
              {renderBody()}
            </>
          )}
        </div>
      </main>

      {/* 삭제 confirm 모달 */}
      <Modal
        open={deleteTarget !== null}
        onClose={() => {
          if (!deleteMutation.isPending) setDeleteTarget(null);
        }}
        title="Service 삭제"
        initialFocusRef={deleteCancelRef}
        returnFocusRef={returnFocusRef}
        footer={
          <>
            <button
              ref={deleteCancelRef}
              type="button"
              onClick={() => {
                receiveNameRef.current = null;
                setDeleteTarget(null);
              }}
              disabled={deleteMutation.isPending}
              className={`h-11 rounded-md border border-stone-300 bg-white px-4 text-sm text-stone-900 hover:bg-stone-50 disabled:opacity-50 ${LIGHT_FOCUS_RING}`}
            >
              취소
            </button>
            <button
              type="button"
              onClick={() => {
                if (deleteTarget !== null) confirmDelete(deleteTarget);
              }}
              disabled={deleteMutation.isPending}
              className={`h-11 rounded-md bg-stone-900 px-4 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50 ${LIGHT_FOCUS_RING}`}
            >
              삭제
            </button>
          </>
        }
      >
        {deleteTarget !== null && (
          // [R21/AC-02-11] T-11 — 계측 설정 동반 삭제 안내 (R-U4). 조건 없이 항상 이 문구 —
          // "있으면" 조건부 표현이라 설정 없는 서비스에서도 거짓이 되지 않는다 (설정 유무 GET 추가 호출 0).
          <p>
            <code className="font-mono text-stone-900">{deleteTarget}</code> 을 삭제하시겠어요?
            trace 데이터는 보존돼요. 저장해 둔 계측 설정이 있으면 함께 지워져요.
          </p>
        )}
      </Modal>
    </div>
  );
}

// ── ServiceRow ────────────────────────────────────────────────────
interface RowProps {
  svc: ServiceInfo;
  searchString: string;
  deleting: boolean;
  onDeleteClick: (name: string) => void;
  onRowClick: (name: string) => void;
  /** [Phase R19] 계측 분석 화면으로 전환 (같은 경로 + ?analyze=). */
  onAnalyzeClick: (name: string) => void;
  /** [R21/AC-02] 계측 설정 화면으로 전환 (같은 경로 + ?config=). */
  onConfigClick: (name: string) => void;
  /** 복귀 시 포커스 복원용 버튼 등록 — 키 = `{종류}:{이름}` (analyze:/config:). */
  registerActionButton: (key: string, el: HTMLButtonElement | null) => void;
  /** [R35 · DD-R35-15] 삭제 뒤 받을 행을 찾는 등록부 — 키 = 서비스 이름. */
  registerRow: (name: string, el: HTMLTableRowElement | null) => void;
}
function ServiceRow({
  svc,
  deleting,
  onDeleteClick,
  onRowClick,
  onAnalyzeClick,
  onConfigClick,
  registerActionButton,
  registerRow,
}: RowProps): ReactNode {
  const handleRowClick = (): void => onRowClick(svc.name);
  const handleRowKey = (e: React.KeyboardEvent<HTMLTableRowElement>): void => {
    if (e.key === 'Enter') {
      onRowClick(svc.name);
    }
  };
  const handleDelete = (e: MouseEvent<HTMLButtonElement>): void => {
    // SH-19 — event.stopPropagation() 의무 (row link 흡수 차단).
    e.stopPropagation();
    onDeleteClick(svc.name);
  };
  const handleAnalyze = (e: MouseEvent<HTMLButtonElement>): void => {
    // SH-19 전례 그대로 — 아래 한 줄(행 클릭 흡수 차단)이 의무다. 빠지면 [계측 분석] 을
    // 눌렀을 때 행 클릭이 흡수해 대시보드로 튄다.
    e.stopPropagation();
    onAnalyzeClick(svc.name);
  };
  const handleConfig = (e: MouseEvent<HTMLButtonElement>): void => {
    // [R21/AC-02] SH-19 전례 그대로 — stopPropagation 의무 (빠지면 행 클릭이 흡수해 대시보드로 튄다).
    e.stopPropagation();
    onConfigClick(svc.name);
  };
  return (
    <tr
      ref={(el) => registerRow(svc.name, el)}
      role="link"
      tabIndex={0}
      onClick={handleRowClick}
      onKeyDown={handleRowKey}
      // [R35 · UXD-R35-09] 끊김 행은 옅은 빨강 바탕(색 + 점선 + 빈 역 + 이름 — 색만으로 말하지 않는다).
      className={`cursor-pointer border-t border-stone-200 text-sm text-stone-900 focus-visible:outline-3 focus-visible:-outline-offset-2 focus-visible:outline-stone-900 ${
        svc.healthStatus === 'inactive' ? 'bg-status-error-tint' : 'hover:bg-stone-50'
      }`}
    >
      <td className="px-4 py-3">
        <StatusGlyph status={svc.healthStatus} />
      </td>
      <td className="px-4 py-3 font-mono [overflow-wrap:anywhere]">{svc.name}</td>
      {/* [Phase R19] T-02 / T-03 — 값 없음은 lastSeenAt 과 **완전히 같은 모양**(`—`). 기본값을 주지
          않았으므로 값 없음은 "아직 agent 를 다시 시작하지 않았다" 한 뜻만 갖는다. */}
      <td className="px-4 py-3 font-mono">
        {svc.agentVersion === null ? (
          <span className="text-stone-300">—</span>
        ) : (
          <span className="text-stone-900">{svc.agentVersion}</span>
        )}
      </td>
      <td className="px-4 py-3 text-stone-500">
        {svc.lastSeenAt === null ? (
          <span className="text-stone-300">—</span>
        ) : (
          <span title={new Date(svc.lastSeenAt).toLocaleString()}>
            {formatHms(svc.lastSeenAt)}
          </span>
        )}
      </td>
      <td className="px-4 py-3 text-right font-mono">
        {svc.traceCount.toLocaleString()}
      </td>
      {/* [Phase R19] 작업 셀 — [계측 분석] [계측 설정] [삭제] 순서 (R21 확장). 되돌릴 수 없는
          [삭제] 를 오른쪽 끝에 그대로 두고 새 액션을 그 안쪽에 둔다. 시각 급은 완전히 같게
          한다(새 버튼에 색 강조 금지 — 색을 주면 [삭제] 보다 강해져서 되돌릴 수 없는 동작이
          상대적으로 약해 보인다).
          [R35 · CM-R35-01 · UXD-R35-13] 「주의」 한 벌도 단추에 쓰지 않는다 — 셋 다 같은 보조 단추 급(높이 44)이고 [삭제] 도 빨갛지 않다. */}
      <td className="px-4 py-3 text-right whitespace-nowrap">
        <span className="inline-flex items-center gap-1">
          {/* T-06 · T-07 · C-01 — 어떤 이유로도 비활성이 되지 않는다 (비활성 조건을 붙이지 않는다). */}
          <button
            ref={(el) => registerActionButton(`analyze:${svc.name}`, el)}
            type="button"
            onClick={handleAnalyze}
            aria-label={`${svc.name} 계측 분석`}
            className={ROW_ACTION_CLASS}
          >
            계측 분석
          </button>
          {/* [R21/AC-02] U-24 — [계측 설정]. C-01 전례 동형: 어떤 이유로도 비활성이 되지 않는다. */}
          <button
            ref={(el) => registerActionButton(`config:${svc.name}`, el)}
            type="button"
            onClick={handleConfig}
            aria-label={`${svc.name} 계측 설정`}
            className={ROW_ACTION_CLASS}
          >
            계측 설정
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            aria-label={`${svc.name} 삭제`}
            className={`${ROW_ACTION_CLASS} disabled:cursor-not-allowed disabled:opacity-50`}
          >
            삭제
          </button>
        </span>
      </td>
    </tr>
  );
}

/** [R35 · UXD-R35-13] 작업 단추 셋 = 같은 보조 단추 급(높이 44 · 흰 바탕 + 테). */
const ROW_ACTION_CLASS = `inline-flex h-11 shrink-0 items-center rounded-md border border-stone-300 bg-white px-3 text-xs text-stone-900 hover:bg-stone-50 ${LIGHT_FOCUS_RING}`;

// ── 「상태 기준」 한 줄 (SH-18 · 그림말 + 이름 + 글) ─────────────────
// [R35 · DD-R35-18 · CM-R35-16] 숫자는 lib/constants 상수에서 만든다(서버 비교 = 이하(<=) · 「넘게」 = 초과).
const toMinutes = (ms: number): number => Math.round(ms / 60_000);
function HealthLegend(): ReactNode {
  const a = toMinutes(HEALTH_ACTIVE_MAX_MS);
  const st = toMinutes(HEALTH_STALE_MAX_MS);
  const rows: ReadonlyArray<[HealthStatus, string]> = [
    ['active', `${a}분 안에 trace 가 들어옴`],
    ['stale', `${a}분 넘게 없음`],
    ['inactive', `${st}분 넘게 없음`],
    ['never', '아직 한 번도 안 들어옴'],
  ];
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-stone-500">
      <span className="font-medium text-stone-900">상태 기준</span>
      {rows.map(([status, text]) => (
        <span key={status} className="inline-flex items-center gap-1.5">
          <StatusGlyph status={status} variant="legend" />
          <span>{text}</span>
        </span>
      ))}
    </div>
  );
}
