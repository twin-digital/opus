// Runs a product build with Godot views in a container of the Godot image, with a virtual display.
// Usage: node run-in-godot-image.ts <archive.tar.gz> [--paused]
import { randomBytes } from 'node:crypto'
import { createInterface } from 'node:readline'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createDockerCli, ensureImage } from '@thrashplay/wishem-renderer-godot'
import type { DockerCli } from '@thrashplay/wishem-renderer-godot'

const DOCKER_DIR = resolve(import.meta.dirname, '..', '..', 'renderer-godot', 'docker')

// The image has no `pgrep`: select the process `node run.mjs` by its command line.
const INTERRUPT =
  'for p in /proc/[0-9]*; do tr "\\0" " " < $p/cmdline | grep -q "^node run.mjs" && kill -INT ${p#/proc/}; done'

export interface RunInGodotImageOptions {
  /**
   * The `.tar.gz` archive of a product build.
   */
  archive: string
  /**
   * Gives `--paused` to the product process.
   */
  paused?: boolean
  /**
   * A `key=value` label for the container. Default: a label that is unique to this run.
   */
  label?: string
  log?: (line: string) => void
  docker?: DockerCli
}

export interface GodotImageRun {
  readonly container: string
  readonly label: string
  /**
   * Resolves with the exit code of the container.
   */
  readonly exited: Promise<number>
  /**
   * Sends SIGINT to the product process.
   */
  interrupt(): void
  /**
   * Removes the container. Gives the same promise on each call.
   */
  close(): Promise<void>
}

/**
 * Starts `node run.mjs` of the archive in a container, with the Godot program of the image.
 */
export const runInGodotImage = (options: RunInGodotImageOptions): GodotImageRun => {
  const log =
    options.log ??
    ((line: string) => {
      console.log(line)
    })
  const docker = options.docker ?? createDockerCli()
  const tag = ensureImage(docker, DOCKER_DIR, log)
  const container = `wishem-product-build-${randomBytes(4).toString('hex')}`
  const label = options.label ?? `wishem-product-build=${randomBytes(4).toString('hex')}`

  const script = 'mkdir /build && tar -xzf /in.tar.gz -C /build && cd /build/* && "$@"'
  const created = docker.run([
    'create',
    '--name',
    container,
    '--label',
    label,
    tag,
    'sh',
    '-c',
    script,
    'sh',
    'xvfb-run',
    '-a',
    '-s',
    '-screen 0 640x360x24',
    'node',
    'run.mjs',
    '--port',
    '0',
    ...(options.paused === true ? ['--paused'] : []),
    '--godot',
    'godot',
    '--',
    '--rendering-driver',
    'opengl3',
    '--audio-driver',
    'Dummy',
  ])
  if (created === undefined) {
    throw new Error('The creation of the container failed.')
  }
  const remove = () => docker.run(['rm', '--force', container])
  let child: ReturnType<DockerCli['spawn']>
  try {
    if (docker.run(['cp', resolve(options.archive), `${container}:/in.tar.gz`]) === undefined) {
      throw new Error('The copy of the archive failed.')
    }
    child = docker.spawn(['start', '--attach', container])
  } catch (error) {
    remove()
    throw error
  }
  for (const input of [child.stdout, child.stderr]) {
    createInterface({ input }).on('line', log)
  }
  const exited = new Promise<number>((resolveExit) => {
    child.once('exit', (code) => {
      resolveExit(code ?? 1)
    })
  })
  let closing: Promise<void> | undefined
  return {
    container,
    label,
    exited,
    interrupt: () => {
      docker.run(['exec', container, 'sh', '-c', INTERRUPT])
    },
    close: () => {
      closing ??= (async () => {
        child.kill()
        remove()
        await Promise.resolve()
      })()
      return closing
    },
  }
}

const main = async () => {
  const args = process.argv.slice(2)
  const archive = args.find((arg) => !arg.startsWith('--'))
  if (archive === undefined) {
    console.error('usage: node run-in-godot-image.ts <archive.tar.gz> [--paused]')
    process.exit(2)
  }
  const run = runInGodotImage({ archive, paused: args.includes('--paused') })
  const stop = () => {
    run.interrupt()
  }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
  const code = await run.exited
  await run.close()
  process.exit(code)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await main()
}
