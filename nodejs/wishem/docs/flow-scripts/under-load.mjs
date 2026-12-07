// Usage: node under-load.mjs [--workers <n>] <command> [<argument>...]
// Runs the command while <n> processes use the CPU (default: one for each CPU), then ends them.
// The exit code is the exit code of the command. Use it inside heavy.mjs for the runs of a test under load.
import { spawn } from 'node:child_process'
import { availableParallelism } from 'node:os'
import { pathToFileURL } from 'node:url'

const BURN = 'for (;;) Math.sqrt(Math.random())'

/** Returns `{ code, pids }`: the exit code of the command and the process ids of the workers. */
export const underLoad = async (command, args, { workers = availableParallelism() } = {}) => {
  const burners = Array.from({ length: workers }, () => spawn(process.execPath, ['-e', BURN], { stdio: 'ignore' }))
  const pids = burners.map((burner) => burner.pid)
  try {
    const code = await new Promise((done) => {
      const child = spawn(command, args, { stdio: 'inherit', env: { ...process.env, LOAD_PIDS: pids.join(',') } })
      child.once('error', () => done(127))
      child.once('exit', (status, signal) => done(status ?? (signal ? 1 : 0)))
    })
    return { code, pids }
  } finally {
    for (const burner of burners) burner.kill('SIGKILL')
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2)
  const workers = args[0] === '--workers' ? Number(args.splice(0, 2)[1]) : undefined
  if (args.length === 0 || (workers !== undefined && !(Number.isInteger(workers) && workers > 0))) {
    console.error('usage: node under-load.mjs [--workers <n>] <command> [<argument>...]')
    process.exit(2)
  }
  const { code } = await underLoad(args[0], args.slice(1), workers === undefined ? {} : { workers })
  process.exit(code)
}
