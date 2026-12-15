// A child program of the recorded library tests. It has no scripts folder.
// It gets a spec file with `record`, `code`, `part`, `hubCode`, and `builtInScripts`, replays the record, and prints the result as JSON.
// Usage: node replay-record.mjs <spec.json>. The packages come from `dist/`.
import { readFile } from 'node:fs/promises'
import { createCode, createStore } from '@thrashplay/wishem-core'
import { createTime } from '@thrashplay/wishem-clock'
import { ReplayError, createHub } from '@thrashplay/wishem-hub'
import { recordedLibrary } from '@thrashplay/wishem-construct-manager/node'
import { createUpdate } from '@thrashplay/wishem-update'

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
const library = await recordedLibrary({
  record: spec.record,
  ...(spec.code === undefined ? {} : { code: spec.code }),
  part: spec.part,
  builtInScripts: spec.builtInScripts,
})
const versions = {}
const scripts = {}
for (let version = 1; version <= library.latest; version += 1) {
  versions[version] = library.get(version)?.digest ?? null
  scripts[version] = library.get(version)?.scripts.map((script) => script.name) ?? null
}
const out = { latest: library.latest, versions, scripts }
try {
  const hub = createHub({
    subsystems: [
      createTime(),
      ...createUpdate({ store: createStore({ model }), library }),
      ...(spec.hubCode === undefined ? [] : [createCode({ id: spec.hubCode })]),
    ],
    checkpointInterval: 1000,
    record: spec.record,
  })
  out.parts = hub.read()
} catch (error) {
  if (!(error instanceof ReplayError)) {
    throw error
  }
  out.error = { seq: error.seq, messages: error.problems.map((problem) => problem.message) }
}
process.stdout.write(JSON.stringify(out))
