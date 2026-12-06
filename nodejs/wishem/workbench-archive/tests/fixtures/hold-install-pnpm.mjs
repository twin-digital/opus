// A test pnpm (WISHEM_TEST_PNPM): runs the real pnpm. It holds one `install` after the test creates the file of
// WISHEM_TEST_PNPM_ARM, and one `view` after the test creates the file of WISHEM_TEST_PNPM_ARM_VIEW. It tells the test
// through the socket of WISHEM_TEST_PNPM_EVENTS and goes on at SIGUSR1.
import { existsSync, rmSync } from 'node:fs'
import { findPackageJSON } from 'node:module'
import { connect } from 'node:net'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

const command = process.argv[2]
const arm = command === 'view' ? process.env.WISHEM_TEST_PNPM_ARM_VIEW : process.env.WISHEM_TEST_PNPM_ARM
if ((command === 'install' || command === 'view') && arm !== undefined && existsSync(arm)) {
  rmSync(arm)
  const released = new Promise((resolve) => process.once('SIGUSR1', resolve))
  const parent = process.ppid
  const watch = setInterval(() => {
    if (process.ppid !== parent) {
      process.exit(0)
    }
  }, 500)
  const limit = setTimeout(() => {
    process.exit(0)
  }, 60_000)
  const events = process.env.WISHEM_TEST_PNPM_EVENTS
  if (events !== undefined) {
    connect(events)
      .on('error', () => undefined)
      .end(`test pnpm holds\n${String(process.pid)}\n${command}\n`)
  }
  await released
  clearInterval(watch)
  clearTimeout(limit)
}
const manifest = findPackageJSON('pnpm', import.meta.url)
await import(pathToFileURL(join(dirname(manifest), 'bin', 'pnpm.mjs')).href)
