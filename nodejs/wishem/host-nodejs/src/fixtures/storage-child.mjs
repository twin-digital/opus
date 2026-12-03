// A child program of the tests. It runs a code storage of `src/` with a real watch and reports to its parent. Start it with `--conditions=source`.
import fs from 'node:fs'
import { registerHooks } from 'node:module'
import path from 'node:path'

// A `.js` import of a file in `src/` resolves to its `.ts` file.
registerHooks({
  resolve: (specifier, context, next) => {
    try {
      return next(specifier, context)
    } catch (error) {
      if (error.code === 'ERR_MODULE_NOT_FOUND' && /^\.{1,2}\/.+\.js$/.test(specifier)) {
        return next(specifier.replace(/\.js$/, '.ts'), context)
      }
      throw error
    }
  },
})
const { codeInputs, createCode } = await import('@thrashplay/wishem-core')
const { createHub, hubInputs } = await import('@thrashplay/wishem-hub')
const { readCodeFolders } = await import('../code-folders.ts')
const { attachCodeStorage } = await import('../code-storage.ts')

const options = JSON.parse(process.argv[2])
const scripts = path.join(options.root, 'scripts')
const model = path.join(options.root, 'model')
fs.mkdirSync(scripts, { recursive: true })
fs.mkdirSync(model, { recursive: true })
for (const [name, text] of Object.entries(options.files ?? {})) {
  fs.writeFileSync(path.join(scripts, name), text)
}

const first = await readCodeFolders({ scripts })
const hub = createHub({ subsystems: [createCode({ id: 'code', files: first.files })] })
const person = hub.attach({ id: 'person', kind: 'input' })
let release = () => {}
// A stop that only a kill ends: the parent kills the process while it waits here.
// The signal is a file in the root, written before the wait, so that the kill cannot lose it.
const freeze = () => {
  fs.writeFileSync(path.join(options.root, 'frozen'), '')
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 120_000)
}
const storage = attachCodeStorage({
  hub,
  id: 'code',
  folders: { scripts },
  modelFolder: model,
  first,
  log: (line) => {
    process.send({ op: 'line', line })
    if (options.stopAfterLine !== undefined && line.includes(options.stopAfterLine)) {
      freeze()
    }
  },
  quietMs: options.quietMs,
  onCommitStep:
    options.stopAt === undefined ?
      undefined
    : (step, target) => {
        if (step === options.stopAt.step && target.endsWith(options.stopAt.name)) {
          freeze()
        }
      },
  onSync: (sync) => process.send({ op: 'sync', sync, code: hub.read().code }),
  holdWrite:
    options.hold ?
      (paths) =>
        new Promise((resolve) => {
          release = resolve
          process.send({ op: 'hold', paths })
        })
    : undefined,
})
hub.start()
storage.watch()

process.on('message', async (message) => {
  if (message.op === 'send') {
    const outcome = await person.submit(codeInputs('code').setFiles(message.files))
    process.send({ op: 'sent', ok: outcome.ok })
  } else if (message.op === 'rewind') {
    const outcome = await person.submit(hubInputs.rewind(message.seq))
    process.send({ op: 'rewound', ok: outcome.ok })
  } else if (message.op === 'resume') {
    release()
  } else if (message.op === 'ping') {
    process.send({ op: 'pong' })
  } else if (message.op === 'close') {
    await storage.close()
    hub.stop()
    process.send({ op: 'closed' }, () => process.exit(0))
  }
})
process.send({ op: 'ready' })
