// 색 미러 — lib/colors.ts 의 *_HEX 값이 index.css @theme 토큰 값과 같은가(DT-R34-11 · AC-R34-01-3 · AC-R34-01-5).
//   값(색 글자) 두 파일 대조라 판정 시험이다 — 소스 모양 비교가 아니다. 토큰 값이 바뀌면 미러도 같이 바꿔야 빨강이 풀린다.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ACCENT_HEX, CAUTION_HEX, CHART_HEX, INK_HEX, STATUS_HEX, STATUS_HEX_HEALTH } from '../lib/colors';

// 시험 환경은 CSS 를 처리하지 않으므로 파일을 그대로 읽는다(faviconMeta.test.ts 꼴).
const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf-8');

/** `@theme` 안 `--이름: #hex;` 한 줄의 값(대문자). 없으면 undefined. */
function token(name: string): string | undefined {
  const m = new RegExp(`--${name}:\\s*(#[0-9A-Fa-f]{6})\\s*;`).exec(css);
  return m?.[1]?.toUpperCase();
}

describe('색 미러 — index.css 토큰과 같은 값', () => {
  it('mirrorsTheTraceStatusAndInkAndChartTokens', () => {
    const pairs: ReadonlyArray<[string, string]> = [
      [STATUS_HEX.ok, 'color-status-ok'],
      [STATUS_HEX.error, 'color-status-error'],
      [STATUS_HEX.slow, 'color-status-slow'],
      [INK_HEX, 'color-stone-900'],
      [CHART_HEX.grid, 'color-stone-200'],
      [CHART_HEX.guide, 'color-stone-300'],
      [CHART_HEX.axis, 'color-stone-400'],
      [CHART_HEX.tick, 'color-stone-500'],
      // [R35 · DD-R35-19] 새 토큰 넷.
      [CAUTION_HEX.bg, 'color-caution-bg'],
      [CAUTION_HEX.line, 'color-caution-line'],
      [CAUTION_HEX.fg, 'color-caution-fg'],
      [ACCENT_HEX, 'color-accent'],
    ];
    for (const [mirror, name] of pairs) {
      expect(token(name), name).toBeDefined();
      expect(mirror.toUpperCase(), name).toBe(token(name));
    }
  });

  it('mirrorsTheHealthSignalTokens', () => {
    for (const key of ['active', 'stale', 'inactive', 'never'] as const) {
      const name = `color-health-${key}`;
      expect(token(name), name).toBeDefined();
      expect(STATUS_HEX_HEALTH[key].toUpperCase(), name).toBe(token(name));
    }
  });
});
