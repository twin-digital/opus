// A child program of the recorded library tests. It loads a real scripts folder, plays the steps of a spec file, and prints the record and the parts as JSON.
// Usage: node record-code.mjs <spec.json>. The packages come from `dist/`.
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { codeInputs, createCode, createStore } from '@thrashplay/wishem-core'
import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import { loadScriptSet } from '@thrashplay/wishem-scripts/node'
import { createScriptLibrary, createUpdate } from '@thrashplay/wishem-update'

const THING = 'ct_11111111-1111-4111-8111-111111111111'
const COUNT = 'fld_11111111-1111-4111-8111-111111111111'
const model = {
  assets: [],
  definitions: [{ id: THING, label: 'Thing', fields: [{ id: COUNT, label: 'count', type: 'number' }] }],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [
        {
          id: 'c_11111111-1111-4111-8111-111111111111',
          type: THING,
          enabled: true,
          fields: { [COUNT]: 0 },
        },
      ],
    },
  ],
}

const spec = JSON.parse(await readFile(process.argv[2], 'utf8'))
const load = (from) => loadScriptSet(from, { builtInScripts: spec.builtInScripts })
const folder = await mkdtemp(join(tmpdir(), 'wishem-record-'))

const put = async (path, text) => {
  await mkdir(dirname(join(folder, path)), { recursive: true })
  await writeFile(join(folder, path), text)
}
const apply = async (files, extra) => {
  for (const [path, text] of Object.entries(files)) {
    const name = path.slice('scripts/'.length)
    if (text === null) {
      await rm(join(folder, name), { force: true })
    } else {
      await put(name, text)
    }
  }
  for (const [path, text] of Object.entries(extra ?? {})) {
    await put(path, text)
  }
}

try {
  await apply(spec.files, spec.extra)
  const library = spec.library === 'none' ? undefined : createScriptLibrary(await load(folder))
  const hub = createHub({
    subsystems: [
      createTime(),
      ...createUpdate({ store: createStore({ model }), ...(library === undefined ? {} : { library }) }),
      ...(spec.codePart === undefined ? [] : [createCode({ id: spec.codePart, files: spec.files })]),
    ],
    checkpointInterval: spec.checkpointInterval ?? 1000,
    recordLimit: spec.recordLimit ?? 100000,
  })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const send = async (value) => {
    const result = await input.submit(value)
    if (!result.ok) {
      throw new Error(`The input ${value.type} gave ${JSON.stringify(result)}`)
    }
  }
  const marks = {}
  await send({ type: 'update/start' })
  for (const step of spec.steps) {
    switch (step.op) {
      case 'tick':
        await send(timeInputs.advance(50))
        break
      case 'mark':
        marks[step.name] = hub.seq
        break
      case 'rewind':
        await send(hubInputs.rewind(typeof step.to === 'string' ? marks[step.to] : step.to))
        break
      case 'edit': {
        if (spec.codePart !== undefined) {
          await send(codeInputs(spec.codePart).setFiles(step.files))
        }
        await apply(step.files, step.extra)
        if (step.load !== false) {
          const set = await load(folder)
          const version = library.add(set)
          await send({ type: 'update/reload', payload: { version, digest: set.digest } })
        }
        break
      }
      default:
        throw new Error(`The step ${step.op} is not known.`)
    }
  }
  process.stdout.write(
    JSON.stringify({ record: { start: hub.recordStart(), inputs: hub.record() }, parts: hub.read(), marks }),
  )
} finally {
  await rm(folder, { recursive: true, force: true })
}
