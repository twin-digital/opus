// @vitest-environment node
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Plugin } from 'vite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { viewScopePlugin } from '../scripts/start.js'
import { VIEW_SCOPE, scopeCssText } from './components/stage-scope.js'

const CSS = 'button { background: red }'

type Transform = (code: string, id: string) => { code: string } | null | undefined

const run = (plugin: Plugin, code: string, id: string) => {
  const hook = plugin.transform as Transform
  return hook.call({}, code, id)
}

describe('viewScopePlugin', () => {
  let root: string
  let product: string
  let project: string

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'view-scope-')))
    product = join(root, 'product-views')
    project = join(root, 'project-views')
    mkdirSync(product)
    mkdirSync(project)
    mkdirSync(join(root, 'other'))
  })

  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
  })

  it('scopes a css module of the product views folder', () => {
    const result = run(viewScopePlugin(product), CSS, join(product, 'a.css'))
    expect(result?.code).toBe(scopeCssText(CSS, VIEW_SCOPE))
    expect(result?.code).toContain(VIEW_SCOPE)
  })

  it('scopes a css module of a sub folder and a module with a query', () => {
    expect(run(viewScopePlugin(product), CSS, join(product, 'sub', 'a.css'))?.code).toContain(VIEW_SCOPE)
    expect(run(viewScopePlugin(product), CSS, join(product, 'a.css?direct'))?.code).toContain(VIEW_SCOPE)
  })

  it('scopes a css module by the real path through a symbolic link', () => {
    writeFileSync(join(product, 'a.css'), CSS)
    const link = join(root, 'link')
    symlinkSync(product, link)
    expect(run(viewScopePlugin(link), CSS, join(product, 'a.css'))?.code).toContain(VIEW_SCOPE)
    expect(run(viewScopePlugin(product), CSS, join(link, 'a.css'))?.code).toContain(VIEW_SCOPE)
  })

  it('returns undefined for a raw or url query, which is JavaScript', () => {
    const plugin = viewScopePlugin(product)
    const js = 'export default "button{}"'
    expect(run(plugin, js, join(product, 'a.css?raw'))).toBeUndefined()
    expect(run(plugin, js, join(product, 'a.css?url'))).toBeUndefined()
    expect(run(plugin, js, join(product, 'a.css?v=1&raw'))).toBeUndefined()
    expect(run(plugin, CSS, join(product, 'a.css?inline'))?.code).toContain(VIEW_SCOPE)
  })

  it('returns undefined outside the product views folder', () => {
    const plugin = viewScopePlugin(product)
    expect(run(plugin, CSS, join(root, 'other', 'a.css'))).toBeUndefined()
    expect(run(plugin, CSS, join(root, 'product-views-x', 'a.css'))).toBeUndefined()
  })

  it('returns undefined for the project views folder', () => {
    expect(run(viewScopePlugin(product), CSS, join(project, 'a.css'))).toBeUndefined()
  })

  it('returns undefined for a tsx module', () => {
    expect(run(viewScopePlugin(product), CSS, join(product, 'a.tsx'))).toBeUndefined()
  })

  it('returns undefined with no folder', () => {
    expect(run(viewScopePlugin(undefined), CSS, join(product, 'a.css'))).toBeUndefined()
  })
})
