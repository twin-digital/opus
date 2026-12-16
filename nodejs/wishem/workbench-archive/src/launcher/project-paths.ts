import { existsSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

export interface ProjectPaths {
  root: string
  workbenchModel: string
  /**
   * The folder `workbench/views/react`, also when it does not exist.
   */
  workbenchViews: string
  productModel: string
  productViews: string
  /**
   * The folder `product/tests`, also when it does not exist.
   */
  productTests: string
  /**
   * The folder `product/scripts`. Absent when it does not exist.
   */
  productScripts?: string
  /**
   * The folder `workbench/scripts`. Absent when it does not exist.
   */
  workbenchScripts?: string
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

/**
 * Gives the paths of the project in a folder. Throws `not-a-project` when a model folder is missing.
 */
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
  const productScripts = join(root, 'product', 'scripts')
  const workbenchScripts = join(root, 'workbench', 'scripts')
  return {
    root,
    workbenchModel: join(root, 'workbench', 'model'),
    workbenchViews: join(root, 'workbench', 'views', 'react'),
    productModel: join(root, 'product', 'model'),
    productViews: join(root, 'product', 'views', 'react'),
    productTests: join(root, 'product', 'tests'),
    ...(isFolder(productScripts) ? { productScripts } : {}),
    ...(isFolder(workbenchScripts) ? { workbenchScripts } : {}),
  }
}
