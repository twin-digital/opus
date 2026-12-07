import { createHash, randomBytes } from 'node:crypto'
import { cpSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { hostname, tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { createDockerCli, ensureImage, type DockerCli } from './docker.ts'

const STOP_SIGNALS = ['SIGINT', 'SIGTERM'] as const

const packageDir = join(import.meta.dirname, '..', '..')

export interface ExportGodotPackOptions {
  /**
   * The folder of the Godot views of the product. The pack holds it as `res://views`.
   */
  viewsDir: string
  /**
   * The path of the `.pck` file to write.
   */
  outFile: string
  log?: (line: string) => void
  /**
   * The time limit of the export in milliseconds. The default is 120000.
   */
  limitMs?: number
  docker?: DockerCli
}

/**
 * The label (`key=value`) that `exportGodotPack` gives to the container of an export to this file.
 */
export const packLabel = (outFile: string): string =>
  `wishem-godot-pack=${createHash('sha1')
    .update(`${hostname()}\0${resolve(outFile)}`)
    .digest('hex')
    .slice(0, 8)}`

const EXPORT =
  'mkdir -p /out; godot --headless --path /srv/godot --import >/dev/null 2>&1; godot --headless --path /srv/godot'

/**
 * Makes the copy of the Godot project: no tests, no import cache, and the views folder as `views/`.
 */
const stageProject = (stage: string, viewsDir: string) => {
  const source = join(packageDir, 'godot')
  cpSync(source, stage, {
    recursive: true,
    filter: (path) => !['tests', 'views', '.godot'].includes(path.slice(source.length + 1).split('/')[0]),
  })
  cpSync(viewsDir, join(stage, 'views'), { recursive: true })
}

const collect = (
  child: ReturnType<DockerCli['spawn']>,
  limitMs: number,
): Promise<{ code: number; output: string; timedOut: boolean }> =>
  new Promise((done) => {
    let output = ''
    const timer = setTimeout(() => {
      child.kill()
      done({ code: 1, output, timedOut: true })
    }, limitMs)
    for (const stream of [child.stdout, child.stderr]) {
      stream.on('data', (chunk: Buffer | string) => {
        output += chunk.toString()
      })
    }
    child.once('exit', (code) => {
      clearTimeout(timer)
      done({ code: code ?? 1, output, timedOut: false })
    })
  })

/**
 * Exports a `.pck` of the Godot application and the Godot views of a product, in a container of the Docker image.
 * The pack needs no export templates. Rejects with the output of Godot when the export fails.
 */
export const exportGodotPack = async (options: ExportGodotPackOptions): Promise<void> => {
  const log =
    options.log ??
    ((line: string) => {
      console.log(line)
    })
  const docker = options.docker ?? createDockerCli()
  const tag = ensureImage(docker, join(packageDir, 'docker'), log)
  const label = packLabel(options.outFile)
  const container = `wishem-godot-pack-${randomBytes(4).toString('hex')}`

  const removeContainers = (ids: string[]) => {
    if (docker.run(['rm', '--force', ...ids]) === undefined) {
      log(`wishem-godot: the container ${ids.join(' ')} was not removed. Run: docker rm --force ${ids.join(' ')}`)
    }
  }

  const old = (docker.run(['ps', '-aq', '--filter', `label=${label}`]) ?? '').split('\n').filter((id) => id !== '')
  if (old.length > 0) {
    removeContainers(old)
  }

  const stage = mkdtempSync(join(tmpdir(), 'wishem-godot-pack-'))
  const onSignal = (signal: NodeJS.Signals) => {
    rmSync(stage, { recursive: true, force: true })
    removeContainers([container])
    removeSignalHandlers()
    // A caller listener of the signal decides about the stop.
    if (process.listenerCount(signal) === 0) {
      process.kill(process.pid, signal)
    }
  }
  const removeSignalHandlers = () => {
    STOP_SIGNALS.forEach((signal) => process.removeListener(signal, onSignal))
  }
  STOP_SIGNALS.forEach((signal) => process.once(signal, onSignal))
  try {
    stageProject(stage, options.viewsDir)
    const created = docker.run([
      'create',
      '--name',
      container,
      '--label',
      label,
      tag,
      'sh',
      '-c',
      `${EXPORT} --export-pack Pack /out/${basename(options.outFile)}`,
    ])
    if (created === undefined) {
      throw new Error('The creation of the container failed.')
    }
    try {
      if (docker.run(['cp', stage, `${container}:/srv/godot`]) === undefined) {
        throw new Error('The copy of the Godot project failed.')
      }
      const limitMs = options.limitMs ?? 120_000
      const { code, output, timedOut } = await collect(docker.spawn(['start', '--attach', container]), limitMs)
      if (timedOut) {
        throw new Error(`The export of the pack did not end within ${String(limitMs)} ms.\n${output}`)
      }
      if (code !== 0) {
        throw new Error(`The export of the pack failed (exit code ${String(code)}).\n${output}`)
      }
      mkdirSync(dirname(options.outFile), { recursive: true })
      if (docker.run(['cp', `${container}:/out/${basename(options.outFile)}`, options.outFile]) === undefined) {
        throw new Error('The copy of the pack failed.')
      }
    } finally {
      removeContainers([container])
    }
  } finally {
    removeSignalHandlers()
    rmSync(stage, { recursive: true, force: true })
  }
  log(`wishem-godot: pack ${options.outFile} is ready`)
}
