// Spike #2299: probes the process that loads this script.
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'
import { task } from '@thrashplay/wishem-scripts'
import type { Handlers } from './Count.script.gen.js'

const attempt = (run: () => void): string => {
  try {
    run()
    return 'allowed'
  } catch (error) {
    return (error as NodeJS.ErrnoException).code ?? String(error)
  }
}

const windows = process.platform === 'win32'
const outside = windows ? 'C:\\Windows\\win.ini' : '/etc/hostname'

console.log(
  `spike-probe ${JSON.stringify({
    pid: process.pid,
    ppid: process.ppid,
    tasks: process.argv.includes('--tasks'),
    check: process.argv.includes('--check'),
    node: process.versions.node,
    electron: process.versions.electron,
    exe: basename(process.execPath),
    execArgv: process.execArgv.map((flag) => flag.split('=')[0]),
    envKeys: Object.keys(process.env),
    permission: typeof process.permission,
    read_outside: attempt(() => readFileSync(outside)),
    write: attempt(() => {
      writeFileSync(windows ? 'C:\\Users\\Public\\spike-write' : '/tmp/spike-write', 'x')
    }),
    child: attempt(() => {
      const result = spawnSync(process.execPath, ['-v'])
      if (result.error) throw result.error
    }),
  })}`,
)

export default {
  'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + 1 } : undefined),
  // A task in the task process of run.mjs.
  peek: task(() => Promise.resolve({ count: 100000 })),
  // Blocks the event loop, so that only the reaper or the system can end the process.
  block: () => {
    const end = Date.now() + 60_000
    while (Date.now() < end) {
      // Wait.
    }
    return undefined
  },
} satisfies Handlers<'peek' | 'block'>
