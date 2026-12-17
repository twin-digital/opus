import { cp, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * The model folder of the problems fixture of `workbench-app`: a correct model with 2 component types and 2 entities.
 */
export const PROBLEM_MODEL = fileURLToPath(
  new URL('../../../workbench-app/tests/fixtures/problems/model', import.meta.url),
)

/**
 * Copies the fixture to a new folder in the system folder for temporary files. The caller removes the folder.
 */
export const copyProblemModel = async (prefix = 'wishem-held-'): Promise<string> => {
  const folder = await mkdtemp(path.join(tmpdir(), prefix))
  await cp(PROBLEM_MODEL, folder, { recursive: true })
  return folder
}

/**
 * Removes the comma at the end of line 17 of `state.json`. The problem is then at line 18, column 5.
 */
export const breakComma = async (folder: string): Promise<void> => {
  const file = path.join(folder, 'state.json')
  const lines = (await readFile(file, 'utf8')).split('\n')
  if (lines[16] !== '    },') {
    throw new Error('line 17 of the fixture is not "    },"')
  }
  lines[16] = '    }'
  await writeFile(file, lines.join('\n'))
}

export const IMAGE_TYPE = 'ct_8a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
export const IMAGE_FIELD = 'fld_9a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
export const IMAGE_ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
export const IMAGE_COMPONENT = 'c_00000000-0000-4000-8000-000000000042'

/**
 * Adds an image asset with the file `assets/ring.png` and its map `asset-files.json` to a correct model folder. The
 * state is on one line, so the fixture comma of `breakComma` does not apply after it.
 */
export const addRingAsset = async (folder: string, ring: Uint8Array, hash: string): Promise<void> => {
  await mkdir(path.join(folder, 'assets'), { recursive: true })
  await writeFile(path.join(folder, 'assets', 'ring.png'), ring)
  await writeFile(
    path.join(folder, 'definitions', `${IMAGE_TYPE}.json`),
    JSON.stringify({
      id: IMAGE_TYPE,
      label: 'Image',
      fields: [{ id: IMAGE_FIELD, label: 'bytes', type: 'bytes', accept: ['image/*'] }],
    }),
  )
  const state = JSON.parse(await readFile(path.join(folder, 'state.json'), 'utf8')) as object
  await writeFile(
    path.join(folder, 'state.json'),
    `${JSON.stringify({
      ...state,
      assets: [
        {
          id: IMAGE_ASSET,
          enabled: true,
          components: [{ id: IMAGE_COMPONENT, type: IMAGE_TYPE, enabled: true, fields: { [IMAGE_FIELD]: hash } }],
        },
      ],
    })}\n`,
  )
  await writeFile(
    path.join(folder, 'asset-files.json'),
    `${JSON.stringify({ files: [{ path: 'assets/ring.png', asset: IMAGE_ASSET, component: IMAGE_COMPONENT, field: IMAGE_FIELD }] }, null, 2)}\n`,
  )
}
