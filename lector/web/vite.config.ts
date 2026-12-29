import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { defineConfig } from 'vitest/config'
import { fromThePage } from './build/live.ts'
import { deckFiles, sharedFiles } from './build/shared-files.ts'

/* The page is one HTML file, lector/web/dist/index.html. It lies in the repository, so that a clone runs without Node, and it is
   what an artifact on claude.ai needs. CI builds it again and compares. */
const lineEnds = { name: 'lector-line-ends', transformIndexHtml: { order: 'pre' as const, handler: (html: string) => html.replaceAll('\r\n', '\n') } } // Windows may have checked it out with others
export default defineConfig({
  base: './',
  plugins: [sharedFiles(), deckFiles(), fromThePage(), react(), viteSingleFile(), lineEnds],
  build: { target: 'es2022', modulePreload: false, reportCompressedSize: false },
  server: { fs: { allow: ['../..'] }, proxy: { '/api': 'http://127.0.0.1:7331', '/map': 'http://127.0.0.1:7331' } },
  test: { environment: 'jsdom', environmentOptions: { jsdom: { url: 'http://127.0.0.1/next' } }, include: ['src/**/*.test.{ts,tsx}', 'build/**/*.test.ts'] },
})
