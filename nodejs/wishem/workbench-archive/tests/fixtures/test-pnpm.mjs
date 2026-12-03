// A test pnpm (WISHEM_TEST_PNPM): prints `test pnpm holds` and waits. Ends when the parent ends, and after 60 seconds.
import { connect } from 'node:net'

console.log('test pnpm holds')
const events = process.env.WISHEM_TEST_PNPM_EVENTS
if (events !== undefined) {
  // The test listens on a Unix socket: the line and the pid are the event of the hold point.
  connect(events)
    .on('error', () => undefined)
    .end(`test pnpm holds\n${String(process.pid)}\n`)
}

const parent = process.ppid
setInterval(() => {
  if (process.ppid !== parent) {
    process.exit(0)
  }
}, 500)
setTimeout(() => {
  process.exit(0)
}, 60_000)
