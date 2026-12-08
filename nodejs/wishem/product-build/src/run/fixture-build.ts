// Makes a build folder for tests: `model/`, `product.json`, and optionally `page/` and a fake Godot program.
import { chmod, cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { RING, RING_HASH, writeAssetProduct } from './asset-product.js'

const SAMPLE_MODEL = join(import.meta.dirname, '..', '..', '..', 'sample-product', 'model')

export interface FixtureOptions {
  page?: boolean
  godot?: boolean
  stepMs?: number
  /**
   * The model holds an asset of `RING`, and the build holds `bytes.json` with its entry.
   */
  asset?: boolean
}

/**
 * Gives the path of a new build folder. The caller removes it.
 */
export const makeFixtureBuild = async (options: FixtureOptions = {}): Promise<string> => {
  const root = await mkdtemp(join(tmpdir(), 'wishem-build-'))
  const { page = true, godot = false, stepMs = 50, asset = false } = options
  if (asset) {
    await writeAssetProduct(join(root, 'model'))
    await rm(join(root, 'model', '.wishem'), { recursive: true })
    const entry = { mediaType: 'image/png', size: RING.length, width: 2, height: 2 }
    await writeFile(join(root, 'bytes.json'), JSON.stringify({ [RING_HASH]: entry }))
  } else {
    await cp(SAMPLE_MODEL, join(root, 'model'), { recursive: true })
  }
  await writeFile(join(root, 'product.json'), JSON.stringify({ name: 'fixture', stepMs, page, godot }))
  if (page) {
    await mkdir(join(root, 'page'))
    await writeFile(join(root, 'page', 'index.html'), '<!doctype html><title>fixture</title>')
  }
  return root
}

/**
 * Writes an executable Node.js script that stands for Godot. It prints the arguments as `args <json>`,
 * then does what `behavior` says. Each behavior ends the script by itself after 60 seconds.
 */
export const writeFakeGodot = async (
  folder: string,
  behavior: 'exit' | 'wait' | 'ignore-term' | 'stderr' | 'signal',
  exitCode = 0,
): Promise<string> => {
  const file = join(folder, 'fake-godot')
  const body = {
    exit: `console.log('wishem-godot: hello')\nprocess.exit(${String(exitCode)})`,
    wait: `process.on('SIGTERM', () => { console.log('got SIGTERM'); process.exit(0) })\nconsole.log('ready')\nsetTimeout(() => process.exit(9), 60000)`,
    stderr: `console.error('wishem-godot: on stderr')\nsetTimeout(() => process.exit(0), 60000)`,
    signal: `console.log('ready')\nprocess.kill(process.pid, 'SIGKILL')`,
    'ignore-term': `process.on('SIGTERM', () => { console.log('got SIGTERM') })\nconsole.log('ready')\nsetTimeout(() => process.exit(9), 60000)`,
  }[behavior]
  await writeFile(file, `#!/usr/bin/env node\nconsole.log('args ' + JSON.stringify(process.argv.slice(2)))\n${body}\n`)
  await chmod(file, 0o755)
  return file
}
