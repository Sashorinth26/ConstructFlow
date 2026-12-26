// How the website is served in development and built. Owner: M3.
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// "npm run dev" gives both from .env. APP_ORIGIN is the one address a person opens.
const origin = new URL(process.env.APP_ORIGIN ?? 'http://localhost:5173');
const serverPort = process.env.PORT ?? '3000';

export default defineConfig({
  root: import.meta.dirname,
  // The browser tests use their own cache, so they do not disturb a running "npm run dev".
  cacheDir: process.env.VITE_CACHE_DIR,
  plugins: [react(), tailwindcss()],
  server: {
    host: 'localhost',
    port: Number(origin.port || 80),
    // Never move to another port: the server accepts changes only from APP_ORIGIN.
    strictPort: true,
    // Requests for /api go on to the server, so the browser sees one website. The browser's
    // Origin header is passed on unchanged, and the server still checks it.
    proxy: { '/api': { target: `http://127.0.0.1:${serverPort}` } },
  },
});
