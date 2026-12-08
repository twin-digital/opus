import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { projectLinks, scriptProcessOptions } from './script-process.js'
import { NOISE, makeLayout } from './script-packages-support.js'

const walks = vi.hoisted(() => ({ count: 0 }))

/**
 * One walk of `outsideLinks` lists the folder `node_modules/.pnpm` once.
 */
vi.mock('node:fs', async (importOriginal) => {
  const original = await importOriginal<typeof import('node:fs')>()
  return {
    ...original,
    readdirSync: ((...args: Parameters<typeof original.readdirSync>) => {
      if (String(args[0]).endsWith('/node_modules/.pnpm')) {
        walks.count += 1
      }
      return original.readdirSync(...args)
    }) as typeof original.readdirSync,
  }
})

describe('the link walk of one start', () => {
  let root = ''
  let scripts = ''

  beforeEach(async () => {
    walks.count = 0
    root = await realpath(await mkdtemp(join(tmpdir(), 'wishem-script-links-')))
    await makeLayout(root, [NOISE])
    scripts = join(root, 'product', 'scripts')
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('walks once for the calls that get the links', () => {
    const links = projectLinks(scripts)
    expect(links).toEqual([])
    for (let call = 0; call < 4; call += 1) {
      scriptProcessOptions(scripts, { link: call % 2 === 0, ...(links === undefined ? {} : { links }) })
    }
    expect(walks.count).toBe(1)
  })

  it('walks for each call that gets no links', () => {
    scriptProcessOptions(scripts, { link: true })
    scriptProcessOptions(scripts, { link: false })
    expect(walks.count).toBe(2)
  })

  it('walks nothing for a folder that is not in a project', () => {
    expect(projectLinks(join(root, 'elsewhere', 'scripts'))).toBeUndefined()
    expect(projectLinks(undefined)).toBeUndefined()
    expect(walks.count).toBe(0)
  })
})
