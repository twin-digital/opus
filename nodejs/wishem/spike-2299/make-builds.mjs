// Spike #2299: makes the builds `sample` (the real `wishem build`), `probe`, and `tasks` in <out>, and the link client.
// Usage: node make-builds.mjs <out>. The packages must be built.
import { execFileSync } from 'node:child_process'
import { cpSync, symlinkSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { buildProduct } from '../product-build/dist/build/build-product.js'

const out = resolve(process.argv[2])
const wishem = resolve(import.meta.dirname, '..')
const views = join(wishem, 'sample-product', 'views', 'react')
const model = join(wishem, 'sample-product', 'model')

execFileSync(
  process.execPath,
  [
    join(wishem, 'command', 'bin', 'wishem.js'),
    'build',
    '--product',
    model,
    '--product-scripts',
    join(wishem, 'sample-product', 'scripts'),
    '--product-views',
    views,
    '--name',
    'sample-product',
    '--out',
    join(out, 'sample'),
  ],
  { stdio: 'inherit' },
)
// The probe scripts get the packages of product-build.
const probeScripts = join(out, 'probe-scripts')
cpSync(join(import.meta.dirname, 'probe-scripts'), probeScripts, { recursive: true })
symlinkSync(join(wishem, 'product-build', 'node_modules'), join(out, 'node_modules'))
await buildProduct({
  product: model,
  productScripts: probeScripts,
  productViews: views,
  name: 'probe',
  stepMs: 1000,
  out: join(out, 'probe'),
})
const tasks = join(wishem, 'product-build', 'src', 'run', 'fixtures', 'task-secrets')
await buildProduct({
  product: join(tasks, 'model'),
  productScripts: join(tasks, 'scripts'),
  name: 'tasks',
  stepMs: 1000,
  out: join(out, 'tasks'),
})
execFileSync(
  'pnpm',
  [
    'dlx',
    'esbuild@0.28.2',
    join(import.meta.dirname, 'client.mjs'),
    '--bundle',
    '--platform=node',
    '--format=esm',
    `--outfile=${join(out, 'client.mjs')}`,
  ],
  { stdio: 'inherit' },
)
