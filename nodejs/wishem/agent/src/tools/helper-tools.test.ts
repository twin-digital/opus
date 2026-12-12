import { codeInputs } from '@thrashplay/wishem-core'
import { hubInputs } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import { readHelper } from './read-helper.js'
import { readHelperSchema } from './schemas.js'
import { rig, TEST_TIMEOUT } from './write-code-test-support.js'

const RULES = 'export const step = 10\n'
const EDITED = 'export const step = 11\n'
const files = { 'scripts/rules.ts': RULES, 'views/picture.tsx': 'export const picture = 1\n' }

describe('readHelper', () => {
  it(
    'gives the file and the text of a helper file of the scripts folder',
    async () => {
      const r = await rig({ productFiles: files })
      expect(await readHelper(r.context, { target: 'product', folder: 'scripts', file: 'rules.ts' })).toEqual({
        ok: true,
        value: { file: 'rules.ts', code: RULES, changedBy: 'start', warnings: [] },
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the text of a helper file of the views folder',
    async () => {
      const r = await rig({ productFiles: files })
      expect(await readHelper(r.context, { target: 'product', folder: 'views', file: 'picture.tsx' })).toMatchObject({
        ok: true,
        value: { file: 'picture.tsx', code: files['views/picture.tsx'] },
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'names readScript for the code file of a script and readView for the code file of a view',
    async () => {
      const r = await rig({ productFiles: files })
      expect(await readHelper(r.context, { target: 'product', folder: 'scripts', file: 'Color.ts' })).toEqual({
        ok: false,
        text: 'The file Color.ts is the code file of the script Color. Use readScript.',
      })
      expect(await readHelper(r.context, { target: 'product', folder: 'views', file: 'Count.tsx' })).toEqual({
        ok: false,
        text: 'The file Count.tsx is the code file of the view Count. Use readView.',
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'lists the helper files for a file that does not exist, or says there is none',
    async () => {
      const r = await rig({ productFiles: files })
      expect(await readHelper(r.context, { target: 'product', folder: 'scripts', file: 'x.ts' })).toEqual({
        ok: false,
        text: 'The scripts folder of the product has no helper file x.ts. The helper files are: rules.ts.',
      })
      expect(await readHelper(r.context, { target: 'product', folder: 'views', file: 'x.ts' })).toMatchObject({
        text: 'The views folder of the product has no helper file x.ts. The helper files are: picture.tsx.',
      })
      const bare = await rig()
      expect(await readHelper(bare.context, { target: 'product', folder: 'scripts', file: 'x.ts' })).toEqual({
        ok: false,
        text: 'The scripts folder of the product has no helper file.',
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'refuses a file name with a path and reads no file',
    async () => {
      const r = await rig({ productFiles: files })
      const result = await readHelper(r.context, { target: 'product', folder: 'scripts', file: '../secret.ts' })
      expect(result.ok).toBe(false)
      expect(result.ok ? '' : result.text).toContain('A helper file name')
      expect(readHelperSchema.safeParse({ target: 'product', folder: 'scripts', file: '' }).success).toBe(false)
      expect(readHelperSchema.safeParse({ target: 'product', folder: 'tests', file: 'a.ts' }).success).toBe(false)
    },
    TEST_TIMEOUT,
  )

  it(
    'gives the errors of the target',
    async () => {
      const r = await rig({ noProduct: true })
      expect(await readHelper(r.context, { target: 'product', folder: 'scripts', file: 'rules.ts' })).toEqual({
        ok: false,
        text: 'The workbench has no product.',
      })
    },
    TEST_TIMEOUT,
  )

  it(
    'gives person and the warning for a hand edit after a write, and wish again after a rewind',
    async () => {
      const r = await rig({ productFiles: files })
      await r.context.port.submit(
        codeInputs('product-code').setFiles({ 'scripts/rules.ts': 'export const step = 12\n' }),
      )
      const person = r.hub.attach({ id: 'code-storage', kind: 'input' })
      await person.submit(codeInputs('product-code').setFiles({ 'scripts/rules.ts': EDITED }))
      expect(await readHelper(r.context, { target: 'product', folder: 'scripts', file: 'rules.ts' })).toEqual({
        ok: true,
        value: {
          file: 'rules.ts',
          code: EDITED,
          changedBy: 'person',
          warnings: [
            'The helper file rules.ts has a hand edit (input 2). Keep each hand edit that the wish does not change.',
          ],
        },
      })
      await person.submit(hubInputs.rewind(1))
      expect(await readHelper(r.context, { target: 'product', folder: 'scripts', file: 'rules.ts' })).toMatchObject({
        ok: true,
        value: { code: 'export const step = 12\n', changedBy: 'wish', warnings: [] },
      })
    },
    TEST_TIMEOUT,
  )
})
