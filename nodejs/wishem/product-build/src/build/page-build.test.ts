// @vitest-environment node
import { readdir, readFile, rm } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { RemoteLink } from '@thrashplay/wishem-hub'
import { build } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { makeFixtureBuild } from '../run/fixture-build.js'
import { startProductProcess } from '../run/product-process.js'
import type { ProductProcess } from '../run/product-process.js'
import { pageConfig } from './page-config.js'

const SAMPLE_VIEWS = resolve(import.meta.dirname, '..', '..', '..', 'sample-product', 'views', 'react')
const BUILD_MS = 90_000
const TEST_MS = 20_000

describe('the page of the sample views', () => {
  let root: string
  let product: ProductProcess
  let link: RemoteLink | undefined

  beforeAll(async () => {
    root = await makeFixtureBuild({ page: true })
    await build(pageConfig(SAMPLE_VIEWS, join(root, 'page')))
    product = await startProductProcess({ root, port: 0, paused: true, log: () => undefined })
  }, BUILD_MS)

  afterAll(async () => {
    link?.close()
    await product.close()
    await rm(root, { recursive: true, force: true })
  })

  const files = async (): Promise<string[]> => {
    const entries = await readdir(join(root, 'page'), { recursive: true, withFileTypes: true })
    return entries
      .filter((entry) => entry.isFile())
      .map((entry) => relative(join(root, 'page'), join(entry.parentPath, entry.name)))
  }

  it('has index.html and JavaScript files, and no source map and no TypeScript file', async () => {
    const names = await files()

    expect(names).toContain('index.html')
    expect(names.some((name) => name.endsWith('.js'))).toBe(true)
    expect(names.filter((name) => name.endsWith('.map') || name.endsWith('.ts') || name.endsWith('.tsx'))).toEqual([])
  })

  it('holds no modulepreload polyfill of Vite', async () => {
    const scripts = (await files()).filter((name) => name.endsWith('.js'))
    expect(scripts.length).toBeGreaterThan(0)

    for (const name of scripts) {
      expect(await readFile(join(root, 'page', name), 'utf8'), name).not.toContain('relList')
    }
  })

  it('gets status 200 for / and for each file of the page', async () => {
    const base = product.pageUrl ?? ''
    const index = await fetch(base, { signal: AbortSignal.timeout(TEST_MS) })
    expect(index.status).toBe(200)
    expect(await index.text()).toBe(await readFile(join(root, 'page', 'index.html'), 'utf8'))

    for (const name of await files()) {
      const response = await fetch(new URL(name, base), { signal: AbortSignal.timeout(TEST_MS) })
      expect(response.status, name).toBe(200)
      await response.arrayBuffer()
    }
  })

  it('serves a page next to a link that gives the store of the sample product', async () => {
    link = await openLink(await webSocketChannel(new WebSocket(product.linkUrl)), [{ id: 'viewer', kind: 'output' }])
    const port = link.ports.viewer
    const store = port.read().store as { definitions: unknown[]; entities: unknown[] } | undefined

    expect(store?.definitions).toHaveLength(4)
    expect(store?.entities).toHaveLength(1)
  })
})
