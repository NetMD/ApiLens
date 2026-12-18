// [R34 · 설계 §5.2 · 부록 A4.2 · A4.3 · UXD-R34-6~9] 대시보드 요약 줄 — 제목(H1) + 세 칸(수집된 trace · 오류 · 1초 넘김).
//   요약 숫자는 단추가 아니다 — 누름 처리기 · role="button" · href 0(INV-R34-04 · DG-R34-7 · <dl>).
//   제목은 알림 영역이 아니다(숫자가 주기마다 바뀐다 · UXD-R34-9). 비는 상태에도 줄 높이를 남긴다.
//   글자는 기획 문구 표(UC-R34-1~10) 그대로 · 새 글자는 sr-only 「필터로 숨김」 하나(부록 A4.5).
import type { ReactNode } from 'react';
import type { ChartSlotStateId } from '../lib/chartSample';
import { formatCount } from '../lib/format';

interface Props {
  /** 401 — 제목 빔 · 세 칸 모름. */
  blocked: boolean;
  summaryKnown: boolean;
  slowKnown: boolean;
  /** 상태 필터 OK — 오류 칸 가림 · 제목 UC-R34-9. */
  brokenMasked: boolean;
  /** `chartSlotState()` 결과 — 첫 응답 전(ST-01)에만 「확인하고 있어요」. */
  chartState: ChartSlotStateId;
  totalCount: number | null;
  errorCount: number | null;
  slowCount: number | null;
}

/** 모름 꼴(UC-R34-6 · UXD-R34-7) — 긴 줄표 한 자 + 읽기 도구용 글. */
function Unknown({ srText }: { srText: string }): ReactNode {
  return (
    <>
      <span aria-hidden="true" className="text-stone-400">
        —
      </span>
      <span className="sr-only">{srText}</span>
    </>
  );
}

function titleText(p: Props): string {
  if (p.blocked) return '';
  if (!p.summaryKnown) return p.chartState === 'ST-01' ? '끊긴 요청을 확인하고 있어요' : ''; // UC-R34-10
  if (p.brokenMasked) return 'OK 만 보는 중이에요'; // UC-R34-9
  if (p.errorCount !== null && p.errorCount > 0) return `지금 ${formatCount(p.errorCount)}건이 끊겼어요`; // UC-R34-7
  return '지금 끊긴 요청이 없어요'; // UC-R34-8
}

const VALUE_CLASS = 'text-[22px] font-bold tabular-nums';
const TITLE_CLASS = 'min-h-[2.25rem] text-[28px] font-bold leading-9 text-balance text-stone-900';

export function DashboardSummary(p: Props): ReactNode {
  const known = !p.blocked && p.summaryKnown;
  const slowKnown = !p.blocked && p.slowKnown;
  const errorShown = known && !p.brokenMasked && p.errorCount !== null;
  const title = titleText(p);
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
      {/* 비어도 줄 높이 유지 — min-h 로 28px 한 줄 몫을 잡는다.
          [R34 스모크 보충 · WIG-D-62] 제목이 빈 갈래(401 · 첫 응답 뒤 모름)는 빈 <h1> 을 남기지 않는다 —
          같은 min-h 의 빈 자리(aria-hidden)만 그려 높이는 그대로 · 읽기 도구에 빈 제목 0. 글자는 새로 만들지 않는다.
          [WIG-D-61] 28px 문장 제목 = text-balance(좁은 창 줄바꿈을 고르게). */}
      {title !== '' ? (
        <h1 className={TITLE_CLASS}>{title}</h1>
      ) : (
        <div aria-hidden="true" className={TITLE_CLASS} />
      )}
      <dl className="flex gap-8">
        <div>
          <dt className="text-xs text-stone-500">수집된 trace</dt>
          <dd className={`${VALUE_CLASS} text-stone-900`}>
            {known && p.totalCount !== null ? formatCount(p.totalCount) : <Unknown srText="아직 모름" />}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-stone-500">오류</dt>
          <dd
            className={`${VALUE_CLASS} ${errorShown && (p.errorCount ?? 0) > 0 ? 'text-status-error-strong' : 'text-stone-900'}`}
          >
            {known && p.brokenMasked ? (
              <Unknown srText="필터로 숨김" />
            ) : errorShown ? (
              formatCount(p.errorCount ?? 0)
            ) : (
              <Unknown srText="아직 모름" />
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-stone-500">
            1초 넘김 <span className="text-stone-500">SLOW · 오류 제외</span>
          </dt>
          <dd
            className={`${VALUE_CLASS} ${slowKnown && (p.slowCount ?? 0) > 0 ? 'text-status-slow-strong' : 'text-stone-900'}`}
          >
            {slowKnown && p.slowCount !== null ? formatCount(p.slowCount) : <Unknown srText="아직 모름" />}
          </dd>
        </div>
      </dl>
    </div>
  );
}
