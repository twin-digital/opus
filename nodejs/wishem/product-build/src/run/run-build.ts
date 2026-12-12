// Test support: a real product build for `run.mjs`, made with `buildProduct` and the scripts of a test.
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildProduct } from '../build/build-product.js'
import { writeAssetProduct } from './asset-product.js'
import type { AssetProductOptions } from './asset-product.js'

const SAMPLE = join(import.meta.dirname, '..', '..', '..', 'sample-product')
const SAMPLE_VIEWS = join(SAMPLE, 'views', 'react')
const GODOT_VIEWS = join(import.meta.dirname, '..', '..', '..', 'renderer-godot', 'godot', 'views')

export const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
export const COLOR_FIELD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'

export interface RunBuildOptions {
  /**
   * The code of the script `Count` and of the script `Color` of the build. The sidecars are the ones of the sample product.
   */
  scripts?: { Count?: string; Color?: string }
  /**
   * The code of the helper file `helper.ts` in the folder of the scripts.
   */
  helper?: string
  /**
   * The build gets a fake Godot pack, so `--godot` works.
   */
  godot?: boolean
  stepMs?: number
  /**
   * The product folder holds an asset of `RING` (`writeAssetProduct`), so the build holds `bytes.json`.
   */
  asset?: boolean
  /**
   * The options of the asset product of `asset`: the name, the bytes, and the hash of the asset file.
   */
  assetOptions?: AssetProductOptions
  /**
   * The hash of the `bytes` value of an entity, with the bytes in the hidden store only. Needs `asset`.
   */
  entityHash?: string
  /**
   * Writes the product folder in place of the sample model. The build holds `bytes.json`.
   */
  writeProduct?: (folder: string) => Promise<unknown>
  /**
   * The build gets the product page of the sample views.
   */
  page?: boolean
}

export interface RunBuild {
  /**
   * The build folder. `node run.mjs` runs in it.
   */
  folder: string
  /**
   * Removes the files of the build.
   */
  dispose(): Promise<void>
}

/**
 * Builds the sample model with the scripts of a test, and no page unless `page` is set. No Docker starts.
 */
export const makeRunBuild = async (options: RunBuildOptions = {}): Promise<RunBuild> => {
  const root = await mkdtemp(join(tmpdir(), 'wishem-run-build-'))
  try {
    const scripts = join(root, 'scripts')
    await mkdir(scripts)
    for (const name of ['Count', 'Color'] as const) {
      for (const file of [`${name}.script.json`, `${name}.script.gen.ts`]) {
        await cp(join(SAMPLE, 'scripts', file), join(scripts, file))
      }
      const code = options.scripts?.[name] ?? (await readFile(join(SAMPLE, 'scripts', `${name}.ts`), 'utf8'))
      await writeFile(join(scripts, `${name}.ts`), code)
    }
    if (options.helper !== undefined) {
      await writeFile(join(scripts, 'helper.ts'), options.helper)
    }
    const folder = join(root, 'product')
    let product = join(SAMPLE, 'model')
    if (options.asset === true) {
      product = join(root, 'product-folder')
      await writeAssetProduct(product, {
        ...options.assetOptions,
        ...(options.entityHash === undefined ? {} : { entityHash: options.entityHash }),
      })
    }
    if (options.writeProduct !== undefined) {
      product = join(root, 'product-folder')
      await options.writeProduct(product)
    }
    await buildProduct({
      product,
      productScripts: scripts,
      ...(options.page === true ? { productViews: SAMPLE_VIEWS } : {}),
      ...(options.godot === true ?
        {
          godotViews: GODOT_VIEWS,
          exportPack: async ({ outFile }) => {
            await writeFile(outFile, 'fake pack')
          },
        }
      : {}),
      name: 'fixture',
      stepMs: options.stepMs ?? 50,
      out: folder,
    })
    return {
      folder,
      dispose: () => rm(root, { recursive: true, force: true }),
    }
  } catch (error) {
    await rm(root, { recursive: true, force: true })
    throw error
  }
}
