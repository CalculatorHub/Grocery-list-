import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

import pkg from './package.json' with { type: 'json' };
import dyadComponentTagger from '@dyad-sh/react-vite-component-tagger';

function readAuthoritativeVersionMeta() {
  try {
    const versionJsonPath = path.resolve(import.meta.dirname, 'public', 'version.json');
    if (fs.existsSync(versionJsonPath)) {
      const parsed = JSON.parse(fs.readFileSync(versionJsonPath, 'utf8')) as Record<string, unknown>;
      return {
        version:
          typeof parsed.version === 'string' && parsed.version
            ? parsed.version
            : typeof parsed.latestVersion === 'string' && parsed.latestVersion
            ? parsed.latestVersion
            : pkg.version || '2.1.0',
        previousVersion:
          typeof parsed.previousVersion === 'string' ? parsed.previousVersion : '2.0.0',
        androidApkVersion:
          typeof parsed.androidApkVersion === 'string' ? parsed.androidApkVersion : '2.0.1',
        buildNumber: Number(parsed.buildNumber) || 1,
        commit: typeof parsed.commit === 'string' ? parsed.commit : 'local',
        releaseDate:
          typeof parsed.releaseDate === 'string' ? parsed.releaseDate : new Date().toISOString(),
      };
    }
  } catch {
    // fallback to package.json
  }
  return {
    version: pkg.version || '2.1.0',
    previousVersion: '2.0.0',
    androidApkVersion: '2.0.1',
    buildNumber: 1,
    commit: 'local',
    releaseDate: new Date().toISOString(),
  };
}

export default defineConfig(() => {
  const versionMeta = readAuthoritativeVersionMeta();
  return {
    define: {
      'import.meta.env.VITE_APP_VERSION': JSON.stringify(versionMeta.version),
      'import.meta.env.VITE_APP_PREVIOUS_VERSION': JSON.stringify(versionMeta.previousVersion),
      'import.meta.env.VITE_ANDROID_APK_VERSION': JSON.stringify(versionMeta.androidApkVersion),
      'import.meta.env.VITE_APP_BUILD_NUMBER': JSON.stringify(String(versionMeta.buildNumber)),
      'import.meta.env.VITE_APP_COMMIT': JSON.stringify(versionMeta.commit),
      'import.meta.env.VITE_APP_RELEASE_DATE': JSON.stringify(versionMeta.releaseDate),
    },
    plugins: [dyadComponentTagger(), 
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: ['theme-init.js', 'icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png'],
        manifest: {
          id: '/',
          name: 'Mana Grocery — మన సరుకుల జాబితా',
          short_name: 'ManaGrocery',
          description:
            'Bilingual Telugu & English monthly grocery planner, checklist, PDF/WhatsApp sharer, and installable shopping app.',
          theme_color: '#16A34A',
          background_color: '#F2F2F7',
          display: 'standalone',
          orientation: 'portrait',
          start_url: '/',
          scope: '/',
          categories: ['shopping', 'lifestyle', 'utilities'],
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,jpeg,webp,woff,woff2}'],
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          navigateFallbackDenylist: [/^\/api\//, /^\/sw\.js$/, /^\/version\.json$/],
          runtimeCaching: [
            {
              urlPattern: /^\/version\.json.*/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^\/api\/.*/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      allowedHosts: ['.run.app', '.vercel.app', 'localhost', '127.0.0.1'],
    },
    preview: {
      allowedHosts: ['.run.app', '.vercel.app', 'localhost', '127.0.0.1'],
    },
  };
});
