import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { ProjectError, projectPaths } from './project-paths.js'

const folders: string[] = []

afterEach(async () => {
  for (const folder of folders.splice(0)) {
    await rm(folder, { recursive: true, force: true })
  }
})

const project = async (without?: string) => {
  const root = await mkdtemp(join(tmpdir(), 'wishem-project-unit-'))
  folders.push(root)
  for (const folder of ['workbench/model', 'product/model']) {
    if (folder !== without) {
      await mkdir(join(root, folder), { recursive: true })
    }
  }
  return root
}

describe('projectPaths', () => {
  it('gives the paths of a project', async () => {
    const root = await project()
    await writeFile(join(root, 'product', 'behaviors.mjs'), 'export const behaviors = []\n')
    await mkdir(join(root, 'product', 'scripts'))
    expect(projectPaths(root)).toEqual({
      root,
      workbenchModel: join(root, 'workbench', 'model'),
      productModel: join(root, 'product', 'model'),
      productViews: join(root, 'product', 'views', 'react'),
      productScripts: join(root, 'product', 'scripts'),
      productCode: join(root, 'product', 'behaviors.mjs'),
    })
  })

  it('gives productScripts when product/scripts exists', async () => {
    const root = await project()
    await mkdir(join(root, 'product', 'scripts'))
    expect(projectPaths(root).productScripts).toBe(join(root, 'product', 'scripts'))
  })

  it('gives no productScripts for a project of an earlier version with product/behaviors.mjs and no product/scripts', async () => {
    const root = await project()
    await writeFile(join(root, 'product', 'behaviors.mjs'), 'export const behaviors = []\n')
    expect(projectPaths(root)).not.toHaveProperty('productScripts')
  })

  it('gives no productScripts when product/scripts is a file', async () => {
    const root = await project()
    await writeFile(join(root, 'product', 'scripts'), '')
    expect(projectPaths(root)).not.toHaveProperty('productScripts')
  })

  it('gives no productCode when behaviors.mjs does not exist', async () => {
    const root = await project()
    expect(projectPaths(root)).not.toHaveProperty('productCode')
  })

  it.each(['workbench/model', 'product/model'])('refuses a folder with no %s', async (missing) => {
    const root = await project(missing)
    let error: unknown
    try {
      projectPaths(root)
    } catch (caught) {
      error = caught
    }
    expect(error).toBeInstanceOf(ProjectError)
    expect((error as ProjectError).reason).toBe('not-a-project')
    expect((error as ProjectError).message).toBe(
      `${root} is not a Wishem project: ${missing} does not exist. Make one with: wishem new <folder>`,
    )
  })
})
