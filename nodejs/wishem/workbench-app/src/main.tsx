import { collectViews, ViewCollectionError, type InputPort, type ViewTable } from '@thrashplay/wishem-renderer-react'
import { createRoot } from 'react-dom/client'
import { onAfterUpdate } from './hot.js'
import { connectHub } from './hub-client.js'
import { Page } from './Page.js'
import { reloadOnRestore } from './reload-on-restore.js'
import type { PagePort } from './tools/page-port.js'
import { loadProductViews, type ProductViews } from './tools/product-views.js'
import { loadProjectViews } from './tools/project-views.js'
import { guardViews, isGuardedError, mergeViews } from './view-guard.js'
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
  const builtIn = loadViews()
  const notices: string[] = []
  let views = guardViews(builtIn)
  let failed: ReadonlySet<string> = new Set()
  const thrown = new Set<string>()
  let drawQueued = false
  const page = createRoot(root, {
    onCaughtError: (error, info) => {
      if (!isGuardedError(error)) {
        console.error(error, info.componentStack)
      }
    },
  })
  let productViews: ProductViews | undefined
  let ports: { output: PagePort; input: InputPort } | undefined
  const draw = () => {
    page.render(
      <>
        <Page port={ports?.output} input={ports?.input} views={views} productViews={productViews} />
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
  const onProductFailure = (file: string) => {
    const url = productViews?.urls.get(file)
    if (url !== undefined) {
      thrown.add(url)
    }
    onFailure(file)
  }
  draw()
  void loadProductViews().then((loaded) => {
    productViews = { ...loaded, views: guardViews(loaded.views, onProductFailure) }
    draw()
  })
  void loadProjectViews().then((project) => {
    failed = project.failed
    views = guardViews(mergeViews(builtIn, project.views), onFailure)
    draw()
  })
  onAfterUpdate((paths) => {
    // React Fast Refresh does not retry a view that threw before the first hot update of the page.
    const changed = paths.map(withoutQuery)
    if (changed.some((path) => failed.has(path) || thrown.has(path))) {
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
