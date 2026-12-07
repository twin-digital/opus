// Test support: a real product build of a product with tasks, made in a pnpm workspace layout.
import { cp, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeLayout } from '@thrashplay/wishem-construct-manager/script-packages-support'
import { buildProduct } from '../build/build-product.js'
import type { RunBuild } from './run-build.js'

const FIXTURES = join(import.meta.dirname, 'fixtures')

/**
 * The IDs of the component, and of the fields, of the fixture product.
 */
export const TASK_COMPONENT = 'c_8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d1e'
export const TASK_PICTURE = 'fld_3d4e5f60-7182-493a-a4b5-c6d7e8f9a0b1'
export const TASK_NOTE = 'fld_4e5f6071-8293-4a4b-85c6-d7e8f9a0b1c2'
/**
 * The hash of `assets/ring.png` of the fixture product with an asset.
 */
export const TASK_ASSET_HASH = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'

export type TaskBuildOptions =
  | {
      /**
       * The fixture product `task-secrets`, with the script `Shot`, which declares the secret `fake-image`.
       */
      fixture: 'task-secrets'
    }
  | {
      fixture?: undefined
      /**
       * The fixture product `task-asset` (an asset, so the build holds `bytes.json`) or `task-no-asset`.
       */
      asset: boolean
      /**
       * The URL and the key that the model gives to the task `fetch`.
       */
      url?: string
      key?: string
    }

/**
 * Builds a fixture product with its scripts. No Docker starts.
 */
export const makeTaskBuild = async (options: TaskBuildOptions): Promise<RunBuild> => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'wishem-task-build-')))
  try {
    await makeLayout(root, [])
    const model = join(root, 'product', 'model')
    await rm(model, { recursive: true })
    const scripts = join(root, 'product', 'scripts')
    if (options.fixture === 'task-secrets') {
      await cp(join(FIXTURES, options.fixture, 'model'), model, { recursive: true })
      await cp(join(FIXTURES, options.fixture, 'scripts'), scripts, { recursive: true })
    } else {
      await cp(join(FIXTURES, options.asset ? 'task-asset' : 'task-no-asset', 'model'), model, { recursive: true })
      const state = join(model, 'state.json')
      await writeFile(
        state,
        (await readFile(state, 'utf8')).replace('URL', options.url ?? '').replace('KEY', options.key ?? ''),
      )
      await cp(join(FIXTURES, 'task-scripts'), scripts, { recursive: true })
    }
    const folder = join(root, 'out')
    await buildProduct({ product: model, productScripts: scripts, name: 'fixture', stepMs: 50, out: folder })
    return { folder, dispose: () => rm(root, { recursive: true, force: true }) }
  } catch (error) {
    await rm(root, { recursive: true, force: true })
    throw error
  }
}
