import { defineConfig } from 'vite'
import { configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import releaseNotes from './vite.releaseNotes.js'

// https://vite.dev/config/
export default defineConfig({
  test: {
    // Parallel Claude sessions leave git worktrees under .claude/worktrees/;
    // their duplicated test files resolve assets from the wrong root and fail.
    exclude: [...configDefaults.exclude, '**/.claude/**'],
  },
  build: {
    // ── Performance: code splitting + minification ──
    target: 'es2020',
    minify: 'terser',
    terserOptions: {
      compress: {
        // Strip chatty console output from production builds (CIO audit L-3):
        // logs can leak scenario/PII context and add noise. console.error is
        // KEPT deliberately — live error output has earned its place here
        // (stale-bundle debugging) and Sentry doesn't capture console.
        pure_funcs: ['console.log', 'console.info', 'console.debug', 'console.warn'],
        drop_console: false,
        passes: 2,
      },
      mangle: true,
    },
    rollupOptions: {
      output: {
        // By path, so react-dom/client and the scheduler land in vendor-react too:
        // the list form left them in the app's own file, re-downloaded on every
        // deploy. In their own file they stay cached until React itself changes.
        manualChunks(id) {
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'vendor-react'
          if (/node_modules\/(@reduxjs\/toolkit|react-redux|redux|redux-thunk|reselect|immer|use-sync-external-store)\//.test(id)) return 'vendor-redux'
        },
      },
    },
    chunkSizeWarningLimit: 800,
  },
  plugins: [
    react(),
    releaseNotes(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png'],
      manifest: {
        name: 'Mortgage Blueprint',
        short_name: 'Blueprint',
        description: 'The supercharged mortgage calculator. Loan scenarios, payment breakdowns, tax savings, and more. Powered by RealStack.',
        theme_color: '#f4f9fc',
        background_color: '#f4f9fc',
        display: 'standalone',
        scope: '/',
        start_url: '/',
        categories: ['finance', 'business'],
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          },
          {
            src: 'icons/icon-1024.png',
            sizes: '1024x1024',
            type: 'image/png'
          }
        ]
      },
      workbox: {
        // Web-push handlers live in public/push-sw.js — generateSW can't emit
        // them itself, so they're imported into the generated worker.
        importScripts: ['push-sw.js'],
        // Cache JS, CSS, and assets — but NOT index.html
        // index.html must always be fetched fresh from the server so that
        // security headers (CSP, HSTS, etc.) are never served from stale cache
        globPatterns: ['**/*.{js,mjs,css,ico,png,svg,woff,woff2}'],
        // Keep the heavy lazy chunks (map view, PDF renderer + worker, OG
        // images) OUT of the install-time precache. They were ~5 MB of the
        // 7 MB precache and most sessions never touch them. The assets-v1
        // runtime rule below caches them on first use instead.
        globIgnores: [
          '**/PPMapView-*.js',
          '**/react-pdf.browser-*.js',
          '**/pdf.worker*',
          '**/pdf-*.js',
          '**/og-*.png',
        ],
        // Ensure index.html is always fetched from network
        navigateFallback: null,
        // Purge precaches left behind by OLD service-worker versions.
        // Early SW builds precached index.html (with its response headers,
        // including CSP) — borrowers who installed those builds were served a
        // stale CSP that blocked the share flow. cleanupOutdatedCaches deletes
        // those old precache buckets the moment the new SW activates.
        cleanupOutdatedCaches: true,
        // Take control immediately on update — don't leave a stale SW driving
        // open tabs until every tab is closed.
        skipWaiting: true,
        clientsClaim: true,
        // Runtime caching for API calls and external resources
        runtimeCaching: [
          {
            // Hashed build assets not in the precache (see globIgnores) cache
            // on first use. Filenames are content-hashed so CacheFirst is safe.
            urlPattern: /\/assets\/.*\.(js|css|woff2?)$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'assets-v1',
              expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 30 }
            }
          },
          // Fonts are self-hosted in public/fonts/ since 2026-10-28 (no Google
          // Fonts request, so visitor IPs never reach Google). The globPatterns
          // above precache fonts.css + the woff2 files with revision hashes, so
          // a font change ships with the next SW — no cache-name bump needed.
          {
            // Cache FRED API rate data (refresh every hour)
            urlPattern: /^https:\/\/api\.stlouisfed\.org\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'fred-rates-cache',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 },
              networkTimeoutSeconds: 5
            }
          },
          {
            // Cache read-only API endpoints (rates, pricepoint)
            // Exclude collab/auth/share endpoints — those must never be cached.
            // NOTE: workbox tests urlPattern against the FULL URL (with origin),
            // so the old /^\/api\/.../ anchor never matched — this rule was dead
            // code. Unanchored pathname match fixes it.
            urlPattern: /\/api\/(rates|pricepoint|propertydetails)/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'api-cache',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 },
              networkTimeoutSeconds: 5
            }
          },
          {
            // Cache Unsplash images (PricePoint photos)
            urlPattern: /^https:\/\/images\.unsplash\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'unsplash-images-cache',
              expiration: { maxEntries: 50, maxAgeSeconds: 60 * 60 * 24 * 30 }
            }
          }
        ]
      }
    })
  ],
  base: './',
})
