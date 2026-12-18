import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Vite 기본 설정 파일 (React + Tailwind CSS 플러그인 연결)
export default defineConfig({
  plugins: [react(), tailwindcss()],
})
