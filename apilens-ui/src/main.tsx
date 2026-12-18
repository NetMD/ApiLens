// React 19 entry point.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// [R34 · DD-R34-14 · 정정 CRX-R34-12] 글꼴 들여오는 자리는 여기 하나 — 꾸러미 CSS 가 글꼴 파일을 가리키고
//   Vite 가 그 파일을 dist/assets 로 옮겨 jar 에 싣는다(바깥 주소 0 · font-display: swap 은 꾸러미 CSS 기본값).
//   굵기 = Sans KR 400 · 500 · 600 · 700 · Mono 400 · 600(UXD-R34-24 · 여섯 굵기). 글꼴 차례는 index.css --font-*.
import '@fontsource/ibm-plex-sans-kr/400.css';
import '@fontsource/ibm-plex-sans-kr/500.css';
import '@fontsource/ibm-plex-sans-kr/600.css';
import '@fontsource/ibm-plex-sans-kr/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/600.css';
import { App } from './App';
import './index.css';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element #root not found in index.html');
}

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
