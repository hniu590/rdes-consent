import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' 讓網站放在 GitHub Pages 任何 repo 名稱下都能正常運作
export default defineConfig({
  plugins: [react()],
  base: './',
});
