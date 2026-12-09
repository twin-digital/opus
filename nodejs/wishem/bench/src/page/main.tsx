import { browserFrames, collectViews } from '@thrashplay/wishem-renderer-react'
import { createRoot } from 'react-dom/client'
import { fullSizeIds, fullSizeModel } from '../full-size.ts'
import { BenchPage } from './BenchPage.tsx'
import type { PageData } from './check-commit.ts'
import { startMotionProbe } from './motion-probe.ts'
import { createFrameStarts, stampFrames } from './stamp-frames.ts'
import { moverPath, stampSocket } from './stamp-socket.ts'

declare global {
  interface Window {
    /**
     * The measurements of the page, and `dev`: true for the development page.
     */
    __wishemBench?: PageData & { readonly dev: boolean }
  }
}

const data: PageData & { dev: boolean } = {
  dev: import.meta.env.DEV,
  arrivals: [],
  commits: {},
  drawnBeforeProbe: 0,
  frameCommits: [],
  positions: [],
}
window.__wishemBench = data

const mover = fullSizeIds.movers[0]
const path = moverPath(fullSizeModel(), mover, fullSizeIds.fields.mover.frame)
const createSocket = (url: string) =>
  stampSocket(new WebSocket(url), path, (stamp) => {
    data.arrivals.push(stamp)
  })

const starts = createFrameStarts()
const frames = stampFrames(browserFrames, starts.start)
startMotionProbe(data, mover)

const views = collectViews(
  import.meta.glob('../views/*.view.json', { eager: true }),
  import.meta.glob(['../views/*.tsx', '!../views/*.test.tsx'], { eager: true }),
)

// For example `?link=ws://127.0.0.1:41377/link`.
const url = new URLSearchParams(location.search).get('link')
const root = document.getElementById('root')
if (root && url !== null) {
  createRoot(root).render(
    <BenchPage
      url={url}
      createSocket={createSocket}
      views={views}
      mover={mover}
      data={data}
      frames={frames}
      starts={starts}
    />,
  )
}
