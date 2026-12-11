import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Supports both root custom domains (Vercel / phamngochai.cv) and subpath deploys (GitHub Pages)
export default defineConfig({
  base: process.env.VITE_BASE_PATH ?? '/',
  plugins: [react()],
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 650,
  },
});
