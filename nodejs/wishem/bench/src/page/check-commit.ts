import type { TickStamp } from './stamp-socket.ts'

export interface Commit {
  /**
   * `performance.now()` at the layout effect of the probe.
   */
  readonly at: number
  readonly valid: boolean
}

/**
 * What the page measured.
 */
export interface PageData {
  /**
   * One stamp for each tick, in the order of arrival.
   */
  readonly arrivals: TickStamp[]
  /**
   * The first commit of the probe for each sequence number.
   */
  readonly commits: Record<number, Commit>
  /**
   * The changes of `data-frame` of the first mover that a commit made before the probe ran.
   */
  drawnBeforeProbe: number
  /**
   * One entry for each frame callback of the renderer: the start time and the time to the end of its commit.
   */
  readonly frameCommits: { readonly at: number; readonly ms: number }[]
  /**
   * The drawn position of the first mover at each frame of the page.
   */
  readonly positions: { readonly at: number; readonly x: number; readonly y: number }[]
}

export interface CommitCheck {
  /**
   * The mutation records of the current commit for the element of the first mover.
   */
  readonly pending: readonly { readonly attributeName: string | null }[]
  /**
   * `data-frame` of the element.
   */
  readonly domFrame: number | undefined
  /**
   * `frame` of the tick of the commit.
   */
  readonly tickFrame: number | undefined
}

/**
 * True when the current commit drew the tick.
 */
export const checkCommit = ({ pending, domFrame, tickFrame }: CommitCheck): boolean =>
  tickFrame !== undefined &&
  domFrame === tickFrame &&
  pending.some(({ attributeName }) => attributeName === 'data-frame')

/**
 * Gives the frame time of each valid tick of the `ticks` ticks after the first `discard` ticks. A tick with no
 * commit, or with a commit that is not valid, has no sample.
 *
 * `applied` holds the sequence number of each tick of the construct. A tick that is between the first and the last
 * measured tick, and that did not reach the page, is `lost` and is not valid.
 */
export const frameSamples = (
  { arrivals, commits }: Pick<PageData, 'arrivals' | 'commits'>,
  discard: number,
  ticks: number,
  applied: Iterable<number>,
) => {
  if (arrivals.length < discard + ticks) {
    throw new Error(`The page holds ${String(arrivals.length)} ticks, not ${String(discard + ticks)}.`)
  }
  const measured = arrivals.slice(discard, discard + ticks)
  const samples = measured.flatMap(({ seq, at }) => {
    const commit = commits[seq] as Commit | undefined
    return commit?.valid === true ? [commit.at - at] : []
  })
  const seqs = measured.map(({ seq }) => seq)
  const arrived = new Set(seqs)
  const first = seqs[0]
  const last = seqs[seqs.length - 1]
  const lost = [...applied].filter((seq) => seq > first && seq < last && !arrived.has(seq)).length
  return { seqs, samples, notValid: measured.length - samples.length + lost, lost }
}

const inWindow = <Entry extends { readonly at: number }>(entries: readonly Entry[], from: number, to: number) =>
  entries.filter(({ at }) => at >= from && at <= to)

/**
 * The milliseconds of the frame commits that started from `from` to `to`.
 */
export const frameCommitSamples = ({ frameCommits }: Pick<PageData, 'frameCommits'>, from: number, to: number) =>
  inWindow(frameCommits, from, to).map(({ ms }) => ms)

/**
 * The distance between two positions in a sequence, for the positions from `from` to `to`.
 */
export const motionSamples = ({ positions }: Pick<PageData, 'positions'>, from: number, to: number) => {
  const drawn = inWindow(positions, from, to)
  return drawn.slice(1).map((next, index) => Math.hypot(next.x - drawn[index].x, next.y - drawn[index].y))
}

/**
 * The count of distinct `x` values in the positions from `from` to `to`.
 */
export const drawnXCount = ({ positions }: Pick<PageData, 'positions'>, from: number, to: number) =>
  new Set(inWindow(positions, from, to).map(({ x }) => x)).size
