// [R35 · DD-R35-14] 설정 화면 구역 이동 단추 넷.
// 누르면 그 구역 h2(tabIndex -1)를 scrollIntoView({ block: 'start' }) 로 굴린 뒤 focus({ preventScroll: true }).
// 부드러운 굴림을 안 쓴다(움직임 줄이기 설정을 따로 가르지 않아도 된다). 주소 `#` 조각 · 새 URL 키 0.
// 이름 = 사용자 말(「보관 기간」「마스킹 룰」) — 구역 제목 글자(Retention · Masking rules)는 그대로 둔다.
import type { ReactNode } from 'react';
import { LIGHT_FOCUS_RING, SETTINGS_SECTION_IDS } from '../../lib/constants';

const ITEMS: ReadonlyArray<{ id: string; label: string }> = [
  { id: SETTINGS_SECTION_IDS.apiKey, label: 'API Key' },
  { id: SETTINGS_SECTION_IDS.retention, label: '보관 기간' },
  { id: SETTINGS_SECTION_IDS.data, label: '데이터 관리' },
  { id: SETTINGS_SECTION_IDS.masking, label: '마스킹 룰' },
];

function goToSection(id: string): void {
  const heading = document.getElementById(id);
  if (!heading) return;
  heading.scrollIntoView?.({ block: 'start' });
  heading.focus({ preventScroll: true });
}

export function SettingsSectionNav(): ReactNode {
  return (
    <nav aria-label="설정 구역">
      <ul className="flex flex-wrap gap-2">
        {ITEMS.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => goToSection(item.id)}
              className={`h-11 rounded-md border border-stone-200 bg-white px-4 text-sm text-stone-900 hover:bg-stone-50 ${LIGHT_FOCUS_RING}`}
            >
              {item.label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
