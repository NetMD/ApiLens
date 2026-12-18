// 대시보드 헤더 — 로고 + 좌측 메뉴 + ServiceSelector + [+] 버튼 + TimeRangeSelector + LiveToggle.
//
// [Phase H] W-02 / W-03 — 사용자 명시 비협상 결정:
//   - W-03: 좌측 가로 메뉴 "Dashboard | Services" (사이드바 / 상단 가로 메뉴 금지)
//   - W-02: ServiceSelector 우측 별도 [+] 버튼 (dropdown 안에 메뉴 항목으로 끼우지 말 것)
//   - SH-06 / NFR-02 / R3 회귀 가드 — 모든 Link 에서 search params 보존
//   - SH-12 활성 표시 = bg-stone-100 text-stone-900 font-medium (밑줄 톤 회피)
//   - SH-17 [+] 버튼 aria-label="Add service" + tooltip "Service 를 추가해요"
// [R28/UXD-35 · AC-28-04-2ⓑ] 접힘 장치 — 한 줄에 안 들어가면 오른쪽 조작 묶음 전체가 아래 줄 오른쪽으로 내려간다
//   (넓은 창은 지금과 같은 한 줄 56px · 아주 좁은 창은 오른쪽 묶음도 안에서 줄을 바꾼다 — 어느 폭에서도 화면 밖 조작 0).
//   클래스만 바꾼다 — 새 요소 0 · hideDashboardControls 게이트 그대로(이 헤더를 쓰는 화면은 대시보드 하나).
// [R34 · DD-R34-18 · UXD-R34-1~4] 어두운 머리띠 — 색 클래스를 띠 토큰으로 · min-h-14 를 두고 위아래 5px
//   (조각 44 + 5 × 2 = 54 < 56 → 한 줄은 지금과 같은 56px) · 로고 옆 세로 구분선은 뺀다. 문구 · aria-* 무변(PS-R34-4).
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { searchAcrossRoutes } from '../lib/routeSearch';
import type { RangePreset } from '../lib/time';
import { BrandNav } from './BrandNav';
import { ServiceSelector } from './ServiceSelector';
import { TimeRangeSelector } from './TimeRangeSelector';
import { LiveToggle } from './LiveToggle';
import { ChartPauseButton } from './ChartPauseButton';
import { BAND_FOCUS_RING } from '../lib/bandClasses';

interface Props {
  service: string | null;
  range: RangePreset;
  live: boolean;
  onServiceChange: (next: string | null) => void;
  onRangeChange: (next: RangePreset) => void;
  onLiveChange: (next: boolean) => void;
  /** [v0.8.0] 차트 일시 정지 — 넘기지 않으면 버튼을 그리지 않는다. */
  chartPaused?: boolean;
  onChartPausedChange?: (next: boolean) => void;
  /** Dashboard 페이지 외부에서 헤더만 재사용할 때 우측 컨트롤 숨김 (Services 페이지 등 향후 확장 대비). */
  hideDashboardControls?: boolean;
}

export function Header({
  service,
  range,
  live,
  onServiceChange,
  onRangeChange,
  onLiveChange,
  chartPaused = false,
  onChartPausedChange,
  hideDashboardControls = false,
}: Props): ReactNode {
  const [searchParams] = useSearchParams();
  // route 전환 링크는 setup 의 step 을 싣지 않는다 (routeSearch 참고).
  const search = searchAcrossRoutes(searchParams);

  return (
    <header className="flex min-h-14 flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-band-raised bg-band px-6 py-[5px]">
      {/* Phase R12 (FR-B4, AC-B4-1): 좌측부 (로고+버전+네비) → BrandNav 공통 승격 (UX-G-01 / 설계 §3.2.1).
          W-03 가로 메뉴 / SH-06 search 보존 / SH-12 활성 표시는 BrandNav 내부로 이동 — 의미 변경 0. */}
      <div className="flex shrink-0 items-center gap-3">
        <BrandNav />
      </div>
      {!hideDashboardControls && (
        <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
          <ServiceSelector value={service} onChange={onServiceChange} />
          {/* W-02: 별도 [+] 버튼 (ServiceSelector dropdown 안 진입 금지) / SH-17 a11y + tooltip / SH-06 search 보존 */}
          <Link
            to={{ pathname: '/setup', search }}
            aria-label="Add service"
            title="Service 를 추가해요"
            className={`inline-flex h-11 w-11 items-center justify-center rounded-md border border-band-line text-base font-medium text-band-fg hover:bg-band-raised ${BAND_FOCUS_RING}`}
          >
            +
          </Link>
          <TimeRangeSelector value={range} onChange={onRangeChange} />
          <LiveToggle value={live} onChange={onLiveChange} />
          {onChartPausedChange !== undefined && (
            <ChartPauseButton value={chartPaused} onChange={onChartPausedChange} />
          )}
        </div>
      )}
    </header>
  );
}
