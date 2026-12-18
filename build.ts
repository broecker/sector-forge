// Bundles src/app.ts and the licence into one self-contained page: dist/index.html
import { build } from 'esbuild'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const out = await build({ entryPoints: ['src/app.ts'], bundle: true, write: false, format: 'iife', target: 'es2022', minify: true, charset: 'utf8' })
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const html = readFileSync('web/index.html', 'utf8')
  .replace('%%OGL%%', () => esc(readFileSync('OGL.txt', 'utf8')))
  .replace('%%SCRIPT%%', () => out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'))
mkdirSync('dist', { recursive: true })
writeFileSync('dist/index.html', html)
console.log(`dist/index.html ${(html.length / 1024).toFixed(0)} KB`)
