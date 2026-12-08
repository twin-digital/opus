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
   * The changes of `data-x` of the first mover that a commit made before the probe ran.
   */
  drawnBeforeProbe: number
}

export interface CommitCheck {
  /**
   * The mutation records of the current commit for the element of the first mover.
   */
  readonly pending: readonly { readonly attributeName: string | null }[]
  /**
   * `data-x` of the element.
   */
  readonly domX: number | undefined
  /**
   * `x` of the tick of the commit.
   */
  readonly tickX: number | undefined
}

/**
 * True when the current commit drew the tick.
 */
export const checkCommit = ({ pending, domX, tickX }: CommitCheck): boolean =>
  tickX !== undefined && domX === tickX && pending.some(({ attributeName }) => attributeName === 'data-x')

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
