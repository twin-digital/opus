import type { Id } from '@thrashplay/wishem-core'
import type { PageData } from './check-commit.ts'

/**
 * At each frame of the page, adds the drawn position of the mover to `data.positions`. Gives the stop function.
 */
export const startMotionProbe = (data: PageData, mover: Id, now: () => number = () => performance.now()) => {
  let handle = 0
  const frame = () => {
    const element = document.querySelector(`[data-wishem-component="${mover}"] [data-mover]`)
    const x = element?.getAttribute('data-x')
    const y = element?.getAttribute('data-y')
    if (typeof x === 'string' && typeof y === 'string') {
      data.positions.push({ at: now(), x: Number(x), y: Number(y) })
    }
    handle = requestAnimationFrame(frame)
  }
  handle = requestAnimationFrame(frame)
  return () => {
    cancelAnimationFrame(handle)
  }
}
