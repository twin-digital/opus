// Test fixture: runs `exportGodotPack` with a fake Docker whose export never ends.
// It prints `stage <folder>` when the export waits, and `docker <arguments>` for each `docker run`.
import { exportGodotPack } from '../src/runner/export-pack.ts'

const [viewsDir, outFile] = process.argv.slice(2)

const hanging = {
  stdin: process.stdin,
  stdout: process.stdin,
  stderr: process.stdin,
  kill: () => undefined,
  once: () => undefined,
}

await exportGodotPack({
  viewsDir,
  outFile,
  log: () => undefined,
  docker: {
    run: (args) => {
      console.log(`docker ${args.join(' ')}`)
      if (args[0] === 'cp' && args[2].endsWith(':/srv/godot')) {
        console.log(`stage ${args[1]}`)
      }
      return args[0] === 'ps' ? '' : 'ok'
    },
    spawn: () => hanging,
  },
})
