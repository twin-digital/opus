// A test pnpm (WISHEM_TEST_PNPM): appends its arguments as one JSON line to WISHEM_TEST_PNPM_ARGS, then runs the real pnpm.
import { appendFileSync } from 'node:fs'
import { findPackageJSON } from 'node:module'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

appendFileSync(process.env.WISHEM_TEST_PNPM_ARGS, `${JSON.stringify(process.argv.slice(2))}\n`)
const manifest = findPackageJSON('pnpm', import.meta.url)
await import(pathToFileURL(join(dirname(manifest), 'bin', 'pnpm.mjs')).href)
