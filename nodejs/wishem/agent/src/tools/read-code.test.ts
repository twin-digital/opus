import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createStore } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MODEL, sampleProductModel, toolContext, wishemPath } from '../test-support.js'
import { readScript, readView } from './read-code.js'
import type { ToolContext } from './types.js'

const SCRIPTS = wishemPath('sample-product/scripts')
const WORKBENCH_VIEWS = wishemPath('workbench-app/src/views')

const hubs: Hub[] = []

const contextOf = async (withProduct = true): Promise<ToolContext> => {
  const subsystems = [
    createStore({ model: MODEL }),
    ...(withProduct ? [createStore({ id: 'product', model: await sampleProductModel() })] : []),
  ]
  const hub = createHub({ subsystems })
  hub.start()
  hubs.push(hub)
  return toolContext(hub, {
    workbench: { views: WORKBENCH_VIEWS },
    ...(withProduct ? { product: { views: wishemPath('sample-product/views/react'), scripts: SCRIPTS } } : {}),
  })
}

afterEach(() => {
  for (const hub of hubs.splice(0)) {
    hub.stop()
  }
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
      const hub = createHub({
        subsystems: [createStore({ model: MODEL }), createStore({ id: 'product', model: await sampleProductModel() })],
      })
      hub.start()
      hubs.push(hub)
      return toolContext(hub, {
        workbench: { views: WORKBENCH_VIEWS },
        product: { views: join(root, 'views'), scripts: join(root, 'scripts') },
      })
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

    it('gives an error result for a script that is a link to a file out of the folder', async () => {
      expect(await readScript(await inRoot(), { target: 'product', name: 'Evil' })).toEqual({
        ok: false,
        text: 'The file Evil.ts is a link to a file out of its folder.',
      })
    })

    it('gives an error result for a view that is a link to a file out of the folder', async () => {
      await symlink(join(root, 'outside.ts'), join(root, 'views', 'Bad.tsx'))
      await writeFile(join(root, 'views', 'Bad.view.json'), '{}')
      expect(await readView(await inRoot(), { target: 'product', name: 'Bad' })).toEqual({
        ok: false,
        text: 'The file Bad.tsx is a link to a file out of its folder.',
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
    const hub = createHub({ subsystems: [createStore({ model: MODEL })] })
    hub.start()
    hubs.push(hub)
    return toolContext(hub, {
      workbench: { views: WORKBENCH_VIEWS },
      product: { views: wishemPath('sample-product/views/react'), scripts: SCRIPTS },
    })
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
