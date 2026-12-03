// A child program of the tests. It runs a code storage of `dist/` with a real watch and reports to its parent.
import fs from 'node:fs'
import path from 'node:path'

import { codeInputs, createCode } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'

import { readCodeFolders } from '../../dist/code-folders.js'
import { attachCodeStorage } from '../../dist/code-storage.js'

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
const storage = attachCodeStorage({
  hub,
  id: 'code',
  folders: { scripts },
  modelFolder: model,
  first,
  log: (line) => process.send({ op: 'line', line }),
  onSync: (sync) => process.send({ op: 'sync', sync }),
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
