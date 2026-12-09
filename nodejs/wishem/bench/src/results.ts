import { execFileSync } from 'node:child_process'
import { availableParallelism, cpus } from 'node:os'
import { fileURLToPath } from 'node:url'
import type { Model } from '@thrashplay/wishem-core'
import { fullSizeIds } from './full-size.ts'

export interface Counts {
  readonly entities: number
  /**
   * The tiles of all rooms.
   */
  readonly tiles: number
  /**
   * The components that the measured ticks wrote.
   */
  readonly moved: number
}

export interface Environment {
  readonly cpu: string
  readonly cores: number
  readonly node: string
  /**
   * Only for a frame case.
   */
  readonly browser?: string
}

/**
 * The content of a result file. It holds no host name and no path.
 */
export interface ResultFile {
  readonly kind: 'tick' | 'frame'
  readonly mode: 'node' | 'production' | 'development'
  readonly stepMs: number
  readonly counts: Counts
  /**
   * Milliseconds. A tick case: `main` has the tick time with one link client, and `second` has the tick time with
   * no client. A frame case: `main` has the tick commit of each valid tick, and `second` has the frame commits.
   */
  readonly samples: { readonly main: readonly number[]; readonly second: readonly number[] }
  /**
   * Logical pixels between two frames. Empty for a tick case.
   */
  readonly motion: readonly number[]
  readonly notValid: number
  readonly environment: Environment
  /**
   * `os.loadavg()` at the start of the case: 1, 5, and 15 minutes.
   */
  readonly loadAverage: readonly number[]
  readonly commit: string
  /**
   * The day in UTC, for example `2026-12-08`.
   */
  readonly date: string
}

/**
 * For example `tick-node-50.json`.
 */
export const resultFileName = ({ kind, mode, stepMs }: Pick<ResultFile, 'kind' | 'mode' | 'stepMs'>): string =>
  `${kind}-${mode}-${String(stepMs)}.json`

export const environment = (): Environment => ({
  cpu: cpus()[0].model,
  cores: availableParallelism(),
  node: process.version,
})

/**
 * The commit of the checkout and the day of the run.
 */
export const runStamp = (): Pick<ResultFile, 'commit' | 'date'> => ({
  commit: execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
    cwd: fileURLToPath(new URL('.', import.meta.url)),
    encoding: 'utf8',
  }).trim(),
  date: new Date().toISOString().slice(0, 10),
})

export const countsOf = (model: Model, moved: number): Counts => ({
  entities: model.entities.length,
  tiles: model.entities
    .flatMap((entity) => entity.components)
    .filter((component) => component.type === fullSizeIds.types.room)
    .reduce((sum, room) => sum + (room.fields[fullSizeIds.fields.room.tiles] as string).replaceAll('\n', '').length, 0),
  moved,
})
