// Vite 설정 — D-08: proxy target은 명시적 IPv4 (127.0.0.1).
// localhost를 쓰면 macOS에서 IPv6(::1)로 resolve되어 Spring Boot의 IPv4 바인딩과
// mismatch가 발생할 수 있다. 운영 환경 트랩 회피를 위한 박제.
//
// Tailwind 4: PostCSS 통합 대신 @tailwindcss/vite 플러그인 사용.
// PostCSS 통합은 lightningcss 4.x와의 ScannerOptions 호환 이슈가 있어 vite 플러그인이 더 안전.
// CSS-first @theme(D-01) 토큰은 src/index.css에 그대로 유지 — 컬러 단일 출처(NFR-05).
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * [R35 · AC-R35-11-6 · UQ-R35-7 임시 = 넣음] 안 쓰는 woff(1) 를 빌드에서 뺀다.
 * fontsource CSS 의 `src:` 는 woff2 다음에 woff 를 대체로 적는다. 대상 브라우저는 모두 woff2 를 읽으므로
 * 대체 쪽 `url(….woff) format('woff')` 만 CSS 변환 전에 지운다 → 그 파일이 산출물에 안 실린다.
 * 꾸러미 판은 그대로(INV-R35-13) · 바깥 요청 0. 사용자가 뒤집으면 이 플러그인 한 줄(plugins 배열)을 뺀다.
 */
function dropLegacyWoff(): Plugin {
  return {
    name: 'apilens-drop-legacy-woff',
    enforce: 'pre',
    transform(code, id) {
      const path = id.split('?')[0] ?? id;
      if (!path.includes('@fontsource') || !path.endsWith('.css')) return null;
      return { code: code.replace(/,\s*url\([^)]*\.woff\)\s*format\(['"]woff['"]\)/g, ''), map: null };
    },
  };
}

export default defineConfig({
  plugins: [dropLegacyWoff(), react(), tailwindcss()],
  server: {
    proxy: {
      '/v1': {
        target: 'http://127.0.0.1:8765',
        changeOrigin: false, // same-host (127.0.0.1:5173 → 127.0.0.1:8765)
      },
    },
  },
});
