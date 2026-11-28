import { existsSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

export interface ProjectPaths {
  root: string
  workbenchModel: string
  productModel: string
  productViews: string
  /** Absent when `product/behaviors.mjs` does not exist. */
  productCode?: string
}

export type ProjectErrorReason = 'exists' | 'not-a-project'

export class ProjectError extends Error {
  readonly reason: ProjectErrorReason

  constructor(reason: ProjectErrorReason, message: string) {
    super(message)
    this.name = 'ProjectError'
    this.reason = reason
  }
}

const isFolder = (path: string) => existsSync(path) && statSync(path).isDirectory()

/** Gives the paths of the project in a folder. Throws `not-a-project` when a model folder is missing. */
export const projectPaths = (folder: string): ProjectPaths => {
  const root = resolve(folder)
  for (const missing of ['workbench/model', 'product/model']) {
    if (!isFolder(join(root, missing))) {
      throw new ProjectError(
        'not-a-project',
        `${root} is not a Wishem project: ${missing} does not exist. Make one with: wishem new <folder>`,
      )
    }
  }
  const productCode = join(root, 'product', 'behaviors.mjs')
  return {
    root,
    workbenchModel: join(root, 'workbench', 'model'),
    productModel: join(root, 'product', 'model'),
    productViews: join(root, 'product', 'views', 'react'),
    ...(existsSync(productCode) ? { productCode } : {}),
  }
}
