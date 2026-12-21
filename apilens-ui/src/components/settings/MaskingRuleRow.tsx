// Phase R12 (FR-B2, AC-B4-2 섹션 ②) — 마스킹 룰 목록 행 (UX §3.4.2).
//
// [R12] AC-B4-3 verbatim: "default 룰 행에 삭제 버튼 비노출 (1차 방어 — UI) + API 4xx (2차 방어 —
// US-B2)" (비협상) — C-05: 렌더 조건 rule.isDefault === false (disabled 가 아닌 **렌더 자체 제거**.
// default 행에는 삭제 버튼 DOM 자체 부재).
//
// 토글: C-03 — default 룰도 토글 가능 (비활성만 가능 = 토글 허용, 삭제만 금지).
// [R35 · CM-R35-09 · DD-R35-13] 스위치는 SwitchControl 한 조각을 쓴다 — R12 에는 Toggle 과 같은 토큰으로
//   이 줄 안에 따로 그렸었다(행 레이아웃이 달라 스위치만 떼어 냄). 잠김 = SwitchControl 의 잠김 꼴(초점 남음).
// [R35 · UXD-R35-26 · UXD-R35-27] 줄 차례 = 이름 · 수 자리 · [삭제] · 스위치(시안). 수 자리(오른쪽 맞춘 고정 폭) — 「샘플 n곳」/「해당 없음」/「꺼짐」/빈 칸.
//   메타 줄은 자르지 않고 줄을 바꾼다(overflow-wrap:anywhere) · title 은 남긴다.
import type { ReactNode } from 'react';
import type { MaskingRule } from '../../types/api';
import { SwitchControl } from '../SwitchControl';
import { RULE_DISABLED_LABEL } from '../../lib/constants';

/**
 * 넷째 칸 값 — 부모(MaskingRulesSection)가 정한다.
 *   undefined = 모양 A(칸 자체를 그리지 않음) · { kind: 'unknown' } = 빈 칸(폭은 남김).
 */
export type RuleHitCell =
  | { kind: 'hits'; count: number }
  | { kind: 'disabled' }
  | { kind: 'unknown' };

interface Props {
  /** 화면 상태 반영본 — enabled 는 낙관 토글 오버라이드 적용 후 값. */
  rule: MaskingRule;
  /** C-03: 해당 행 mutation pending 만 disabled (다른 행은 영향 0). */
  togglePending: boolean;
  /** C-05: deleteRule.isPending. */
  deletePending: boolean;
  onToggle: (rule: MaskingRule) => void;
  onDelete: (rule: MaskingRule) => void;
  /** [R35 · DD-R35-09] 없으면 모양 A — 수 자리 칸을 그리지 않는다(빈 칸으로 남기지 않음 · UXD-R35-25). */
  hitCell?: RuleHitCell | undefined;
}

function hitCellText(cell: RuleHitCell): string {
  if (cell.kind === 'disabled') return RULE_DISABLED_LABEL;
  if (cell.kind === 'hits') return cell.count > 0 ? `샘플 ${cell.count}곳` : '해당 없음';
  return '';
}

export function MaskingRuleRow({
  rule,
  togglePending,
  deletePending,
  onToggle,
  onDelete,
  hitCell,
}: Props): ReactNode {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-stone-900">{rule.name}</span>
          {rule.isDefault ? (
            // T-14 — 텍스트 라벨이 1차 구분 (색 단독 구분 금지)
            <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-500">
              기본 제공
            </span>
          ) : (
            // T-15
            <span className="rounded border border-stone-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-stone-500">
              커스텀
            </span>
          )}
        </div>
        {/* 메타 줄 — enum 값은 데이터 값 표기 톤 그대로 (한글 의역 금지, UX §3.4.2) */}
        <p className="mt-0.5 font-mono text-xs text-stone-500 [overflow-wrap:anywhere]" title={rule.pattern}>
          {rule.ruleType} · {rule.pattern} · {rule.maskStrategy}
        </p>
      </div>

      {hitCell !== undefined && (
        // [R35 · UXD-R35-27] 수 자리 — 모름이면 글만 비우고 폭은 남긴다(줄이 흔들리지 않게).
        <span
          data-testid="rule-hit-cell"
          className={`w-[6.5rem] shrink-0 text-right font-mono text-xs ${
            hitCell.kind === 'hits' && hitCell.count > 0 ? 'font-semibold text-stone-900' : 'text-stone-500'
          }`}
        >
          {hitCellText(hitCell)}
        </span>
      )}

      {/* C-05 1차 방어 — rule.isDefault === false 일 때만 렌더 (비노출. default 행 DOM 자체 부재) */}
      {rule.isDefault === false && (
        <button
          type="button"
          onClick={() => onDelete(rule)}
          disabled={deletePending}
          aria-label={`${rule.name} 삭제`}
          className="rounded px-2 py-1 text-xs text-stone-500 hover:bg-stone-100 hover:text-[var(--color-status-error)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          삭제
        </button>
      )}

      {/* 토글 스위치 — aria-label = T-16. C-03: 그 줄 저장 중에만 잠김(다른 줄은 그대로) */}
      <SwitchControl
        checked={rule.enabled}
        onChange={() => onToggle(rule)}
        disabled={togglePending}
        aria-label={`${rule.name} 활성화`}
      />
    </li>
  );
}
