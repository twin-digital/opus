// Test fixture: runs `exportGodotPack` with a fake Docker whose export never ends.
// It prints `stage <folder>` when the export waits, `docker <arguments>` for each `docker run`, and `log <line>` for each log line.
// Mode `caller`: the process has its own listener for each stop signal. The listener prints `caller <signal>`.
// The process then ends by itself with exit code 7 after 1 s.
// Mode `rm-fails`: each `docker rm` fails.
import { exportGodotPack } from '../src/runner/export-pack.ts'

const [viewsDir, outFile, mode] = process.argv.slice(2)

const hanging = {
  stdin: process.stdin,
  stdout: process.stdin,
  stderr: process.stdin,
  kill: () => undefined,
  once: () => undefined,
}

if (mode === 'caller') {
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      console.log(`caller ${signal}`)
      setTimeout(() => process.exit(7), 1000)
    })
  }
}

await exportGodotPack({
  viewsDir,
  outFile,
  log: (line) => {
    console.log(`log ${line}`)
  },
  docker: {
    run: (args) => {
      console.log(`docker ${args.join(' ')}`)
      if (args[0] === 'cp' && args[2].endsWith(':/srv/godot')) {
        console.log(`stage ${args[1]}`)
      }
      if (args[0] === 'rm' && mode === 'rm-fails') {
        return undefined
      }
      return args[0] === 'ps' ? '' : 'ok'
    },
    spawn: () => hanging,
  },
})
