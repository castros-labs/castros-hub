import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    outDir: 'dist/hub',
    emptyOutDir: true,
    // The Firestore SDK alone is ~530 kB minified; it loads after sign-in, outside the initial bundle.
    chunkSizeWarningLimit: 600,
  },
  server: { port: 5173, strictPort: true },
});
