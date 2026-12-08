import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Vite 빌드 및 개발 서버 설정
 * - React 플러그인 및 Tailwind CSS v4 플러그인 등록
 * - GitHub Actions(GitHub Pages) 빌드 시 저장소 경로(/libant/)를 base로 자동 적용
 * - pdfjs-dist의 ESM 워커 파일 처리를 위한 optimizeDeps 설정 포함
 */
export default defineConfig({
  base: process.env.GITHUB_ACTIONS === 'true' ? '/libant/' : '/',
  plugins: [react(), tailwindcss()],
  optimizeDeps: {
    include: ['pdfjs-dist'],
  },
  server: {
    port: 5173,
    open: false,
  },
});
