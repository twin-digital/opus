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
    await mkdir(join(root, 'product', 'scripts'))
    await mkdir(join(root, 'workbench', 'scripts'))
    expect(projectPaths(root)).toEqual({
      root,
      workbenchModel: join(root, 'workbench', 'model'),
      workbenchViews: join(root, 'workbench', 'views', 'react'),
      workbenchScripts: join(root, 'workbench', 'scripts'),
      productModel: join(root, 'product', 'model'),
      productViews: join(root, 'product', 'views', 'react'),
      productScripts: join(root, 'product', 'scripts'),
      productTests: join(root, 'product', 'tests'),
    })
  })

  it('gives productTests, also when product/tests does not exist', async () => {
    const root = await project()
    expect(projectPaths(root).productTests).toBe(join(root, 'product', 'tests'))
  })

  it('gives workbenchViews when workbench/views/react exists', async () => {
    const root = await project()
    await mkdir(join(root, 'workbench', 'views', 'react'), { recursive: true })
    expect(projectPaths(root).workbenchViews).toBe(join(root, 'workbench', 'views', 'react'))
  })

  it('gives workbenchViews, also when workbench/views/react does not exist', async () => {
    const root = await project()
    expect(projectPaths(root).workbenchViews).toBe(join(root, 'workbench', 'views', 'react'))
  })

  it('gives productScripts when product/scripts exists', async () => {
    const root = await project()
    await mkdir(join(root, 'product', 'scripts'))
    expect(projectPaths(root).productScripts).toBe(join(root, 'product', 'scripts'))
  })

  it('gives no productScripts for a project of an earlier version with no product/scripts', async () => {
    const root = await project()
    expect(projectPaths(root)).not.toHaveProperty('productScripts')
  })

  it('gives no productScripts when product/scripts is a file', async () => {
    const root = await project()
    await writeFile(join(root, 'product', 'scripts'), '')
    expect(projectPaths(root)).not.toHaveProperty('productScripts')
  })

  it('gives workbenchScripts when workbench/scripts exists', async () => {
    const root = await project()
    await mkdir(join(root, 'workbench', 'scripts'))
    expect(projectPaths(root).workbenchScripts).toBe(join(root, 'workbench', 'scripts'))
  })

  it('gives no workbenchScripts for a project of an earlier version with no workbench/scripts', async () => {
    const root = await project()
    expect(projectPaths(root)).not.toHaveProperty('workbenchScripts')
  })

  it('gives no workbenchScripts when workbench/scripts is a file', async () => {
    const root = await project()
    await writeFile(join(root, 'workbench', 'scripts'), '')
    expect(projectPaths(root)).not.toHaveProperty('workbenchScripts')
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
