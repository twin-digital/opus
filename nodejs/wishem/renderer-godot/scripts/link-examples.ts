import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { examples, malformedPatches, patchExamples } from '@thrashplay/wishem-hub/link/examples'

const fixtures = join(dirname(fileURLToPath(import.meta.url)), '..', 'godot', 'tests', 'fixtures')

const write = (name: string, value: unknown) => {
  const target = join(fixtures, name)
  writeFileSync(target, `${JSON.stringify(value, null, 2)}\n`)
  console.log(`Wrote ${target}`)
}

write('link-examples.json', examples)
write('patch-examples.json', { patchExamples, malformedPatches })
