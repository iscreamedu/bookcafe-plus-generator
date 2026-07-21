import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // GitHub Pages는 https://아이디.github.io/저장소명/ 하위 경로로 서비스되므로
  // 빌드 시에만 저장소명을 base로 사용 (로컬 개발은 기존처럼 / 루트)
  base: process.env.GITHUB_PAGES ? '/bookcafe-plus-generator/' : '/',
  server: {
    port: 5173,
  },
});
