/** Bản AI Research chạy trên máy: build ra dist/ mở được bằng mọi máy chủ tĩnh. */
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [react()],
  build: { outDir: 'dist', emptyOutDir: true },
});
