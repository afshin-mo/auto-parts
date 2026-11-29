import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    // در توسعه، /api به بکند Nest محلی هدایت می‌شود (در Vercel با rewrite در vercel.json)
    server: { port: 5174, proxy: { '/api': { target: env.VITE_API_PROXY || 'http://localhost:3000', changeOrigin: true } } },
  };
});
