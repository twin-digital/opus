import { describe, expect, it } from 'vitest'
import { findWorkbenchModule, workbenchModuleLine } from './module-check.js'

const REPO = '/work/opus/nodejs/wishem'

describe('findWorkbenchModule', () => {
  it.each(['workbench', 'workbench-app', 'command'])('finds a module of %s', (name) => {
    const id = `${REPO}/${name}/src/index.ts`

    expect(findWorkbenchModule([`${REPO}/hub/src/hub.ts`, id])).toBe(id)
  })

  it('finds a module of a published package of the workbench', () => {
    const id = '/x/node_modules/@thrashplay/wishem-workbench-app/dist/index.js'

    expect(findWorkbenchModule([id])).toBe(id)
  })

  it('finds a module of Vite', () => {
    const id = '/x/node_modules/.pnpm/vite@8.0.0/node_modules/vite/dist/node/index.js'

    expect(findWorkbenchModule([id])).toBe(id)
  })

  it('finds a module of construct-manager other than the product construct and the ids', () => {
    const id = `${REPO}/construct-manager/src/launchers.ts`

    expect(findWorkbenchModule([`${REPO}/construct-manager/src/product-construct.ts`, id])).toBe(id)
  })

  it.each([
    `${REPO}/construct-manager/src/launchers/docker.ts`,
    `${REPO}/construct-manager/dist/launchers/docker.js`,
    '/x/node_modules/@thrashplay/wishem-construct-manager/dist/sub/x.js',
  ])('finds a module of construct-manager in a sub-folder: %s', (id) => {
    expect(findWorkbenchModule([id])).toBe(id)
  })

  it.each([`${REPO}/construct-manager/src/sub/ids.ts`, `${REPO}/construct-manager/src/sub/product-construct.ts`])(
    'finds a module in a sub-folder that has the name of an allowed module: %s',
    (id) => {
      expect(findWorkbenchModule([id])).toBe(id)
    },
  )

  it('passes the reaper of construct-manager', () => {
    expect(
      findWorkbenchModule([`${REPO}/construct-manager/src/reaper.ts`, `${REPO}/construct-manager/dist/reaper.js`]),
    ).toBeUndefined()
  })

  it('passes the product construct and the ids of construct-manager', () => {
    expect(
      findWorkbenchModule([
        `${REPO}/construct-manager/src/product-construct.ts`,
        `${REPO}/construct-manager/src/ids.ts`,
        `${REPO}/construct-manager/dist/product-construct.js`,
      ]),
    ).toBeUndefined()
  })

  it('finds a module of construct-manager with a name that only ends like an allowed name', () => {
    const id = `${REPO}/construct-manager/src/not-product-construct.ts`

    expect(findWorkbenchModule([id])).toBe(id)
  })

  it.each([`${REPO}/construct-manager/src/ids.tsx`, `${REPO}/construct-manager/src/reaper.js.map`])(
    'finds a module of construct-manager with a name that only starts like an allowed name: %s',
    (id) => {
      expect(findWorkbenchModule([id])).toBe(id)
    },
  )

  it('passes the modules that a product holds, and the helpers of Vite', () => {
    expect(
      findWorkbenchModule([
        `${REPO}/hub/src/hub.ts`,
        `${REPO}/workbench-extra/src/x.ts`,
        `${REPO}/sample-product/src/index.ts`,
        '/x/node_modules/react/index.js',
        '\0vite/preload-helper.js',
        '\0vite/modulepreload-polyfill.js',
      ]),
    ).toBeUndefined()
  })

  it('ignores the marks of a plugin in an ID', () => {
    const id = `${REPO}/command/src/cli.ts`

    expect(findWorkbenchModule([`\0${id}?commonjs-proxy`])).toBe(id)
  })
})

describe('workbenchModuleLine', () => {
  it('gives the line of the spec', () => {
    expect(workbenchModuleLine('/a/b.ts')).toBe('wishem: the build holds /a/b.ts, which is not part of a product')
  })
})
