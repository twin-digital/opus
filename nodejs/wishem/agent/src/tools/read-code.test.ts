import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { codeInputs, createCode, createStore } from '@thrashplay/wishem-core'
import { stagesFolder } from '@thrashplay/wishem-image-pipeline/node'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import type { Hub } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { codeSubsystems, MODEL, sampleProductModel, toolContext, wishemPath } from '../test-support.js'
import { readScript, readView } from './read-code.js'
import { storeDesignerWish } from './stored-wish.js'
import type { ToolContext } from './types.js'

const SCRIPTS = wishemPath('sample-product/scripts')
const WORKBENCH_VIEWS = wishemPath('workbench-app/src/views')

const hubs: Hub[] = []

const contextOf = async (withProduct = true): Promise<ToolContext> => {
  const subsystems = [
    createStore({ model: MODEL }),
    ...(withProduct ? [createStore({ id: 'product', model: await sampleProductModel() })] : []),
  ]
  const folders: ToolContext['folders'] = {
    workbench: { views: WORKBENCH_VIEWS },
    ...(withProduct ? { product: { views: wishemPath('sample-product/views/react'), scripts: SCRIPTS } } : {}),
  }
  const hub = createHub({ subsystems: [...subsystems, ...codeSubsystems(folders)] })
  hub.start()
  hubs.push(hub)
  return toolContext(hub, folders)
}

afterEach(() => {
  for (const hub of hubs.splice(0)) {
    hub.stop()
  }
})

describe('the code of a stage type of Wishem', () => {
  it.each(['File', 'Result'])('readScript gives the script %s of the package', async (name) => {
    const context = await contextOf()
    const folders = { workbench: { scripts: SCRIPTS } }
    expect(await readScript({ ...context, folders }, { target: 'workbench', name })).toEqual({
      ok: true,
      value: {
        name,
        code: await readFile(join(stagesFolder, `${name}.ts`), 'utf8'),
        sidecar: await readFile(join(stagesFolder, `${name}.script.json`), 'utf8'),
        changedBy: 'start',
        warnings: [],
      },
    })
  })

  it('readView says that a stage type with no view file has no view', async () => {
    expect(await readView(await contextOf(), { target: 'workbench', name: 'File' })).toEqual({
      ok: false,
      text: 'The view File does not exist: the views folder has no file File.tsx.',
    })
  })
})

describe('readScript', () => {
  it('gives the code and the sidecar of a script of the product', async () => {
    const result = await readScript(await contextOf(), { target: 'product', name: 'Color' })
    expect(result).toEqual({
      ok: true,
      value: {
        name: 'Color',
        code: await readFile(join(SCRIPTS, 'Color.ts'), 'utf8'),
        sidecar: await readFile(join(SCRIPTS, 'Color.script.json'), 'utf8'),
        changedBy: 'start',
        warnings: [],
      },
    })
  })

  describe('with files outside the scripts folder', () => {
    let root = ''

    beforeEach(async () => {
      root = await mkdtemp(join(tmpdir(), 'wishem-read-code-'))
      await mkdir(join(root, 'scripts'))
      await mkdir(join(root, 'views'))
      await writeFile(join(root, 'secret.ts'), 'export const secret = 1\n')
      await writeFile(join(root, 'secret.script.json'), '{}')
      await writeFile(join(root, 'outside.ts'), 'export const outside = 1\n')
      await writeFile(join(root, 'scripts', 'Evil.script.json'), '{}')
      await symlink(join(root, 'outside.ts'), join(root, 'scripts', 'Evil.ts'))
    })

    afterEach(async () => {
      await rm(root, { recursive: true, force: true })
    })

    const inRoot = async () => {
      const folders: ToolContext['folders'] = {
        workbench: { views: WORKBENCH_VIEWS },
        product: { views: join(root, 'views'), scripts: join(root, 'scripts') },
      }
      const hub = createHub({
        subsystems: [
          createStore({ model: MODEL }),
          createStore({ id: 'product', model: await sampleProductModel() }),
          ...codeSubsystems(folders),
        ],
      })
      hub.start()
      hubs.push(hub)
      return toolContext(hub, folders)
    }

    it.each(['../secret', '/etc/passwd', 'a/b', 'Color/../Color', 'Color\0', '..', ''])(
      'gives the error of the name rule for the name %j and reads no file',
      async (name) => {
        const result = await readScript(await inRoot(), { target: 'product', name })
        expect(result).toEqual({
          ok: false,
          text: `The name "${name}" is not correct. A name matches ^[A-Za-z][A-Za-z0-9]*$.`,
        })
      },
    )

    it('gives the error of a missing file for a script that is a link, which is not in the part', async () => {
      expect(await readScript(await inRoot(), { target: 'product', name: 'Evil' })).toEqual({
        ok: false,
        text: 'The script Evil does not exist: the scripts folder has no file Evil.ts.',
      })
    })

    it('gives the error of a missing file for a view that is a link, which is not in the part', async () => {
      await symlink(join(root, 'outside.ts'), join(root, 'views', 'Bad.tsx'))
      await writeFile(join(root, 'views', 'Bad.view.json'), '{}')
      expect(await readView(await inRoot(), { target: 'product', name: 'Bad' })).toEqual({
        ok: false,
        text: 'The view Bad does not exist: the views folder has no file Bad.tsx.',
      })
    })
  })

  it('gives an error result that names a script that does not exist', async () => {
    const result = await readScript(await contextOf(), { target: 'product', name: 'Missing' })
    expect(result.ok).toBe(false)
    expect(result.ok ? '' : result.text).toContain('Missing')
  })

  it('gives an error result for the workbench, which has no scripts folder', async () => {
    expect(await readScript(await contextOf(), { target: 'workbench', name: 'Color' })).toEqual({
      ok: false,
      text: 'The workbench has no scripts folder.',
    })
  })

  it('gives the text of the product for a target with no product', async () => {
    expect(await readScript(await contextOf(false), { target: 'product', name: 'Color' })).toEqual({
      ok: false,
      text: 'The workbench has no product.',
    })
  })
})

describe('a target with product folders and no product store', () => {
  const noProductStore = (): ToolContext => {
    const folders: ToolContext['folders'] = {
      workbench: { views: WORKBENCH_VIEWS },
      product: { views: wishemPath('sample-product/views/react'), scripts: SCRIPTS },
    }
    const hub = createHub({ subsystems: [createStore({ model: MODEL }), ...codeSubsystems(folders)] })
    hub.start()
    hubs.push(hub)
    return toolContext(hub, folders)
  }

  it('gives the text of the product and no code, for readScript and readView', async () => {
    const context = noProductStore()
    const none = { ok: false, text: 'The workbench has no product.' }
    expect(await readScript(context, { target: 'product', name: 'Color' })).toEqual(none)
    expect(await readView(context, { target: 'product', name: 'Color' })).toEqual(none)
  })
})

describe('readView', () => {
  it('gives the code and the sidecar of a view of the workbench', async () => {
    const result = await readView(await contextOf(), { target: 'workbench', name: 'AppBar' })
    expect(result).toEqual({
      ok: true,
      value: {
        name: 'AppBar',
        code: await readFile(join(WORKBENCH_VIEWS, 'AppBar.tsx'), 'utf8'),
        sidecar: await readFile(join(WORKBENCH_VIEWS, 'AppBar.view.json'), 'utf8'),
        changedBy: 'start',
        warnings: [],
      },
    })
  })

  it('gives an error result that names a view that does not exist', async () => {
    const result = await readView(await contextOf(), { target: 'workbench', name: 'Missing' })
    expect(result.ok).toBe(false)
    expect(result.ok ? '' : result.text).toContain('Missing')
  })

  it('gives an error result for a name with a path', async () => {
    const result = await readView(await contextOf(), { target: 'workbench', name: '../AppBar' })
    expect(result.ok).toBe(false)
  })
})

describe('readScript and readView from the state', () => {
  const VIEWS = wishemPath('sample-product/views/react')
  const FOLDERS: ToolContext['folders'] = {
    workbench: { views: WORKBENCH_VIEWS },
    product: { views: VIEWS, scripts: SCRIPTS },
  }
  const HAND = '// by hand\nexport default {}\n'
  const WROTE = 'export default {} // by the wish\n'

  const rig = async (files: Record<string, string> = {}, withParts = true) => {
    const hub = createHub({
      subsystems: [
        createStore({ model: MODEL }),
        createStore({ id: 'product', model: await sampleProductModel() }),
        ...(withParts ?
          [
            createCode({ id: 'code', files: {} }),
            createCode({
              id: 'product-code',
              files: {
                'scripts/Count.ts': await readFile(join(SCRIPTS, 'Count.ts'), 'utf8'),
                'scripts/Count.script.json': await readFile(join(SCRIPTS, 'Count.script.json'), 'utf8'),
                'views/Count.tsx': await readFile(join(VIEWS, 'Count.tsx'), 'utf8'),
                'views/Count.view.json': await readFile(join(VIEWS, 'Count.view.json'), 'utf8'),
                ...files,
              },
            }),
          ]
        : []),
      ],
    })
    hub.start()
    hubs.push(hub)
    return { hub, context: toolContext(hub, FOLDERS), person: hub.attach({ id: 'person', kind: 'input' }) }
  }

  it('gives the text of the part when the file on the disk differs', async () => {
    const { context } = await rig({ 'scripts/Count.ts': WROTE, 'views/Count.tsx': WROTE })
    expect(await readScript(context, { target: 'product', name: 'Count' })).toMatchObject({
      ok: true,
      value: { code: WROTE },
    })
    expect(await readView(context, { target: 'product', name: 'Count' })).toMatchObject({
      ok: true,
      value: { code: WROTE },
    })
  })

  it('gives the error of a missing file for a file that is on the disk and not in the part', async () => {
    const { context } = await rig()
    expect(await readScript(context, { target: 'product', name: 'Color' })).toEqual({
      ok: false,
      text: 'The script Color does not exist: the scripts folder has no file Color.ts.',
    })
  })

  it('gives the error of a target that keeps no code in the state', async () => {
    const { context } = await rig({}, false)
    const text = 'The product keeps no code in the state.'
    expect(await readScript(context, { target: 'product', name: 'Count' })).toEqual({ ok: false, text })
    expect(await readView(context, { target: 'product', name: 'Count' })).toEqual({ ok: false, text })
  })

  it('gives wish for a write of the wish', async () => {
    const { context } = await rig()
    await context.port.submit(codeInputs('product-code').setFiles({ 'scripts/Count.ts': WROTE }))
    expect(await readScript(context, { target: 'product', name: 'Count' })).toMatchObject({
      ok: true,
      value: { code: WROTE, changedBy: 'wish', warnings: [] },
    })
  })

  it('gives person and the warning for a hand edit after a write, and wish again after a rewind', async () => {
    const { context, person } = await rig()
    await context.port.submit(codeInputs('product-code').setFiles({ 'scripts/Count.ts': WROTE }))
    await person.submit(codeInputs('product-code').setFiles({ 'scripts/Count.ts': HAND }))
    expect(await readScript(context, { target: 'product', name: 'Count' })).toMatchObject({
      ok: true,
      value: {
        code: HAND,
        changedBy: 'person',
        warnings: ['The script Count has a hand edit (input 2). Keep each hand edit that the wish does not change.'],
      },
    })
    await person.submit(hubInputs.rewind(1))
    expect(await readScript(context, { target: 'product', name: 'Count' })).toMatchObject({
      ok: true,
      value: { code: WROTE, changedBy: 'wish', warnings: [] },
    })
    await person.submit(hubInputs.rewind(0))
    expect(await readScript(context, { target: 'product', name: 'Count' })).toMatchObject({
      ok: true,
      value: { changedBy: 'start', warnings: [] },
    })
  })

  it('gives the warning of a hand edit of the sidecar of a view', async () => {
    const { context, person } = await rig()
    await person.submit(
      codeInputs('product-code').setFiles({ 'views/Count.view.json': '{"kind":"react","componentType":"x"}' }),
    )
    expect(await readView(context, { target: 'product', name: 'Count' })).toMatchObject({
      ok: true,
      value: {
        changedBy: 'person',
        warnings: ['The view Count has a hand edit (input 1). Keep each hand edit that the wish does not change.'],
      },
    })
  })

  describe('with the stored wish of a script', () => {
    const COLOR = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
    const place = { kind: 'component-type', target: 'product', componentType: COLOR } as const
    const HAND_WARNING = (seq: number) =>
      `The script Color has a hand edit (input ${String(seq)}). Keep each hand edit that the wish does not change.`
    const colorFiles = async (code?: string) => ({
      'scripts/Color.ts': code ?? (await readFile(join(SCRIPTS, 'Color.ts'), 'utf8')),
      'scripts/Color.script.json': await readFile(join(SCRIPTS, 'Color.script.json'), 'utf8'),
    })

    it('warns of a hand edit after a panel wish with a new text', async () => {
      const { context, person } = await rig(await colorFiles())
      await person.submit(codeInputs('product-code').setFiles({ 'scripts/Color.ts': HAND }))
      expect(await storeDesignerWish(context, place, 'Flicker between cold colors.')).toEqual({
        ok: true,
        written: true,
      })
      expect(await readScript(context, { target: 'product', name: 'Color' })).toMatchObject({
        ok: true,
        value: { code: HAND, changedBy: 'person', warnings: [HAND_WARNING(1)] },
      })
    })

    it('gives no warning after a panel wish with a new text and no hand edit', async () => {
      const { context } = await rig(await colorFiles())
      await storeDesignerWish(context, place, 'Flicker between cold colors.')
      expect(await readScript(context, { target: 'product', name: 'Color' })).toMatchObject({
        ok: true,
        value: { changedBy: 'start', warnings: [] },
      })
    })

    it('warns after a restart when wishCode does not agree with the wish and the code', async () => {
      const { context } = await rig(await colorFiles(HAND))
      expect(await readScript(context, { target: 'product', name: 'Color' })).toMatchObject({
        ok: true,
        value: {
          changedBy: 'start',
          warnings: ['The script Color has a hand edit. Keep each hand edit that the wish does not change.'],
        },
      })
    })

    it('gives no restart warning for a sidecar with no wishCode', async () => {
      const files = await colorFiles(HAND)
      const sidecar = JSON.parse(files['scripts/Color.script.json']) as Record<string, unknown>
      delete sidecar.wishCode
      const { context } = await rig({ ...files, 'scripts/Color.script.json': JSON.stringify(sidecar) })
      expect(await readScript(context, { target: 'product', name: 'Color' })).toMatchObject({
        ok: true,
        value: { changedBy: 'start', warnings: [] },
      })
    })

    it('gives no restart warning when the last input of the sidecar is from a wish', async () => {
      const { context } = await rig(await colorFiles(HAND))
      await storeDesignerWish(context, place, 'Flicker between cold colors.')
      expect(await readScript(context, { target: 'product', name: 'Color' })).toMatchObject({
        ok: true,
        value: { changedBy: 'start', warnings: [] },
      })
    })
  })
})
