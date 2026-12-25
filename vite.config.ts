import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // RF-HUB-09: installable, with the app shell cached by the service worker.
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script', // external registerSW.js: the CSP allows no inline scripts
      // Own service worker (src/sw/sw.ts), bundled by Vite. generateSW writes absolute import paths
      // that break when the checkout path contains a quote.
      strategies: 'injectManifest',
      srcDir: 'src/sw',
      filename: 'sw.ts',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png', 'theme-init.js'],
      manifest: {
        id: '/',
        name: "castro's hub",
        short_name: 'Hub',
        description: 'Finance, Tech e Test num só portal.',
        lang: 'pt-PT',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#171717',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
    }),
  ],
  build: {
    outDir: 'firebase/dist/hub', // next to firebase.json: the CLI refuses to deploy folders outside it
    emptyOutDir: true,
    // The Firestore SDK alone is ~530 kB minified; it loads after sign-in, outside the initial bundle.
    chunkSizeWarningLimit: 600,
  },
  server: { port: 5173, strictPort: true },
});
