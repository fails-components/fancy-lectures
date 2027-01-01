import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import eslint from 'vite-plugin-eslint'
import wasm from 'vite-plugin-wasm'
import topLevelAwait from 'vite-plugin-top-level-await'
import { VitePWA } from 'vite-plugin-pwa'
import path from 'path'
import { fileURLToPath } from 'url'
import process from 'node:process'
// import { visualizer } from 'rollup-plugin-visualizer'

const ENV_PREFIX = 'REACT_APP_'

export default defineConfig(() => {
  const dirname = path.dirname(fileURLToPath(import.meta.url))
  return {
    build: {
      outDir: 'build',
      target: 'es2022'
    },
    resolve: {
      alias: {
        '@fails-components/avcomponents': path.resolve(
          dirname,
          '../avcomponents/src/index.ts'
        ),
        '@fails-components/avcore': path.resolve(
          dirname,
          '../avcore/dist/interface.js'
        ),
        '@fails-components/avkeystore': path.resolve(
          dirname,
          '../avkeystore/src/keystore.ts'
        ),
        '@fails-components/avreactwidgets': path.resolve(
          dirname,
          '../avreactwidgets/src/index.ts'
        ),
        '@fails-components/data': path.resolve(dirname, '../data/src/data.ts'),
        '@fails-components/drawobjects': path.resolve(
          dirname,
          '../drawobjects/src/drawobjects.ts'
        ),
        '@fails-components/uicommon/fails-theme.css': path.resolve(
          dirname,
          '../uicommon/src/fails-theme.css'
        ),
        '@fails-components/uicommon/latex': path.resolve(
          dirname,
          '../uicommon/src/latex.tsx'
        ),
        '@fails-components/uicommon': path.resolve(
          dirname,
          '../uicommon/src/index.ts'
        ),
        '@tabler/icons-react': '@tabler/icons-react/dist/esm/icons/index.mjs'
      }
    },
    plugins: [
      react(),
      eslint({
        overrideConfigFile: path.resolve(dirname, '../../eslint.config.js'),
        cwd: path.resolve(dirname, '../../'),
        // Disable caching while you are debugging config issues
        cache: false,
        include: ['src/**/*.js', 'src/**/*.jsx', 'src/**/*.ts', 'src/**/*.tsx']
      }),
      wasm(),
      topLevelAwait(),
      VitePWA({
        registerType: 'autoUpdate',
        workbox: {
          sourcemap: true,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,wasm}'],
          globIgnores: ['**/vision_wasm_module_internal-*.wasm', '**/libav-*.*']
        },
        runtimeCaching: [
          {
            urlPattern: /.*vision_wasm_module_internal.*\.*$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'mediapipe-wasm-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 30
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            urlPattern: /.*libav.*\.*$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'libav-wasm-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 30
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          }
        ]
      }) /* ,
      visualizer({
        open: true, // Automatically opens the report in your browser after build
        filename: 'bundle-stats-lectureapp.html',
        gzipSize: true,
        brotliSize: true
      }) */
    ],
    worker: {
      format: 'es'
    },
    server: {
      port: 3000,
      hmr: {
        protocol: 'ws',
        port: 3000,
        host: 'localhost'
      },
      allowedHosts: ['.ngrok.app', '.trycloudflare.com'],
      watch: {
        ignored: [
          '!**/node_modules/@fails-components/avcomponents/**',
          '!**/node_modules/@fails-components/avcore/**',
          '!**/node_modules/@fails-components/avkeystore/**',
          '!**/node_modules/@fails-components/avreactwidgets/**',
          '!**/node_modules/@fails-components/data/**',
          '!**/node_modules/@fails-components/drawobjects/**',
          '!**/node_modules/@fails-components/uicommon/**'
        ]
      }
    },
    base: process?.env?.PUBLIC_URL
      ? process.env.PUBLIC_URL
      : '/static/lecture/',
    optimizeDeps: {
      exclude: [
        '@fails-components/avcomponents',
        '@fails-components/avcore',
        '@fails-components/avkeystore',
        '@fails-components/avreactwidgets',
        '@fails-components/data',
        '@fails-components/drawobjects',
        '@fails-components/uicommon',
        '@mediapipe/tasks-vision'
      ],
      include: ['pdfjs-dist', 'libav.js']
    },
    envPrefix: ENV_PREFIX
  }
})
