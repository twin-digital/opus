import { collectViews, ViewCollectionError, type InputPort, type ViewTable } from '@thrashplay/wishem-renderer-react'
import { createRoot } from 'react-dom/client'
import { onAfterUpdate, startFastRefresh } from './hot.js'
import { connectHub } from './hub-client.js'
import { Page } from './Page.js'
import { reloadOnRestore } from './reload-on-restore.js'
import { reportShownError, watchShownErrors } from './session/shown-errors.js'
import type { PagePort } from './tools/page-port.js'
import { loadProductViews, type ProductViews } from './tools/product-views.js'
import { loadProjectViews } from './tools/project-views.js'
import { createViewFailures } from './view-failures.js'
import { guardViews, mergeViews, reportUnguarded } from './view-guard.js'
import { collectAppViews } from './views.js'
import '@thrashplay/wishem-ui/theme.css'

const loadViews = (): ViewTable => {
  try {
    return collectAppViews()
  } catch (error) {
    if (!(error instanceof ViewCollectionError)) {
      throw error
    }
    console.error(error.message)
    return collectViews({}, {})
  }
}

const withoutQuery = (path: string): string => path.split('?', 1)[0] ?? path

const root = document.getElementById('root')
if (root) {
  watchShownErrors({ root: document.body, post: reportShownError })
  const builtIn = loadViews()
  const builtInTypes = new Set(builtIn.keys())
  const notices: string[] = []
  let views = guardViews(builtIn)
  let failed: ReadonlySet<string> = new Set()
  let loadFailed: ReadonlySet<string> = new Set()
  const viewFailures = createViewFailures()
  let drawQueued = false
  const page = createRoot(root, { onCaughtError: reportUnguarded })
  let productViews: ProductViews | undefined
  let ports: { output: PagePort; input: InputPort } | undefined
  const draw = () => {
    page.render(
      <>
        <Page
          port={ports?.output}
          input={ports?.input}
          views={views}
          builtInTypes={builtInTypes}
          productViews={productViews}
          viewFailures={viewFailures}
        />
        <div role='status' className='sr-only'>
          {notices.map((text, index) => (
            <p key={index}>{text}</p>
          ))}
        </div>
      </>,
    )
  }
  const onFailure = (file: string) => {
    notices.push(`The view ${file} cannot be drawn.`)
    if (!drawQueued) {
      drawQueued = true
      queueMicrotask(() => {
        drawQueued = false
        draw()
      })
    }
  }
  draw()
  void startFastRefresh().then(() => {
    void loadProductViews().then((loaded) => {
      loadFailed = loaded.loadFailed
      productViews = { ...loaded, views: guardViews(loaded.views, onFailure, viewFailures) }
      draw()
    })
    void loadProjectViews().then((project) => {
      failed = project.failed
      views = guardViews(mergeViews(builtIn, project.views), onFailure)
      draw()
    })
  })
  onAfterUpdate((paths) => {
    const changed = paths.map(withoutQuery)
    if (changed.some((path) => loadFailed.has(path))) {
      location.reload()
    }
    if (changed.some((path) => failed.has(path))) {
      location.reload()
    }
  })
  reloadOnRestore(window, () => {
    location.reload()
  })
  connectHub({
    onPorts: ({ output, input }) => {
      ports = { output, input }
      draw()
    },
  })
}
