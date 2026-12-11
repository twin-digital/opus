import type { ConstructList } from '@thrashplay/wishem-construct-manager'
import { Renderer, type InputPort, type ViewTable } from '@thrashplay/wishem-renderer-react'
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { PROBLEMS_ID, type Id } from '@thrashplay/wishem-core'
import { Dock, type DockTab } from './components/Dock.js'
import { countProblems } from './components/problem-order.js'
import { ProblemCounts } from './components/ProblemCounts.js'
import { ProblemsPanel } from './components/ProblemsPanel.js'
import type { PanelModel } from './components/ProductPanel.js'
import { Splitter, ZeroState } from '@thrashplay/wishem-ui'
import type { PagePort } from './tools/page-port.js'
import { ComponentTypeTool } from './tools/ComponentTypeTool.js'
import { PackagesTool } from './tools/PackagesTool.js'
import { ProductTool } from './tools/ProductTool.js'
import type { ProductViews } from './tools/product-views.js'
import { ScriptFault } from './tools/ScriptFault.js'
import { RunTool } from './tools/RunTool.js'
import { SettingsTool } from './tools/SettingsTool.js'
import { useProblems } from './tools/problem-sources.js'
import { WishTool } from './tools/WishTool.js'
import { usePart } from './tools/use-part.js'
import { useStageLink, type StageState } from './tools/use-stage-link.js'
import { clampDockHeight } from './layout-store.js'
import { usePageLayout } from './use-page-layout.js'
import { useWideLayout } from './use-wide-layout.js'

export interface PageProps {
  /**
   * No value before the first link.
   */
  port: PagePort | undefined
  /**
   * The port for the inputs of the views. No value before the first link.
   */
  input: InputPort | undefined
  views: ViewTable
  /**
   * The React views of the product, for the stage.
   */
  productViews: ProductViews | undefined
}

/**
 * The component type panel that is open.
 */
interface OpenType {
  target: PanelModel
  type: Id
  component: Id
}

interface BelowProps {
  port: PagePort
  input: InputPort | undefined
  stage: StageState
  selection: readonly string[]
  onSelection: (selection: readonly string[]) => void
  open: OpenType | undefined
  onOpen: (open: OpenType | undefined) => void
}

/**
 * The product panel when the port reads a part `product`, and the zero state when it does not. An open component
 * type panel shows after the product panel, which stays mounted and hidden.
 */
const Below = ({ port, input, stage, selection, onSelection, open, onOpen }: BelowProps) =>
  usePart(port, 'product') === undefined ?
    <ZeroState label='Workbench' message='Nothing to show yet.' />
  : <>
      <div hidden={open !== undefined}>
        <ProductTool port={port} input={input} stage={stage} onSelection={onSelection} onOpenType={onOpen} />
      </div>
      {open && (
        <ComponentTypeTool
          port={port}
          input={input}
          stage={stage}
          target={open.target}
          type={open.type}
          selection={selection}
          onBack={() => {
            onOpen(undefined)
          }}
        />
      )}
    </>

interface ContentProps extends Omit<BelowProps, 'stage'> {
  productViews: ProductViews | undefined
}

/**
 * The product panel, the Packages panel, and the Settings panel, with the run area beside them when the port reads a part `constructs`.
 */
const Content = ({ port, input, productViews, selection, onSelection, open, onOpen }: ContentProps) => {
  const constructs = usePart(port, 'constructs') as ConstructList | undefined
  const hasRun = constructs !== undefined
  const stage = useStageLink('play', constructs?.constructs.play)
  const wide = useWideLayout()
  if (!hasRun) {
    return (
      <main className='min-h-0 flex-1 overflow-y-auto'>
        <Below
          port={port}
          input={input}
          stage={stage}
          selection={selection}
          onSelection={onSelection}
          open={open}
          onOpen={onOpen}
        />
        <PackagesTool port={port} input={input} />
        <SettingsTool />
      </main>
    )
  }
  const panel = (
    <div key='panel' className='min-w-0 flex-1 min-[1200px]:overflow-y-auto'>
      <Below
        port={port}
        input={input}
        stage={stage}
        selection={selection}
        onSelection={onSelection}
        open={open}
        onOpen={onOpen}
      />
      <PackagesTool port={port} input={input} />
      <SettingsTool />
    </div>
  )
  const run = (
    <aside
      key='run'
      aria-label='Run'
      className='flex shrink-0 flex-col border-b border-line p-4 min-[1200px]:w-[672px] min-[1200px]:overflow-y-auto min-[1200px]:border-b-0 min-[1200px]:border-l'
    >
      <RunTool port={port} input={input} productViews={productViews} stage={stage} />
    </aside>
  )
  return (
    <main className='flex min-h-0 flex-1 flex-col overflow-y-auto min-[1200px]:flex-row min-[1200px]:overflow-hidden'>
      {wide ? [panel, run] : [run, panel]}
    </main>
  )
}

interface BottomDockProps {
  port: PagePort
  input: InputPort | undefined
  selection: readonly string[]
  /**
   * Pixels. No value: the maximum height `--dock-max-height`.
   */
  height: number | undefined
  folded: boolean
  onHeight: (height: number | undefined) => void
  onFold: (folded: boolean) => void
}

/**
 * The window height in pixels. Follows the `resize` event of the window.
 */
const useWindowHeight = (): number => {
  const [height, setHeight] = useState(() => window.innerHeight)
  useEffect(() => {
    const update = () => {
      setHeight(window.innerHeight)
    }
    update()
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('resize', update)
    }
  }, [])
  return height
}

/**
 * The height in pixels of the element of the ref while `active`. Follows its size when the browser has
 * `ResizeObserver`.
 */
const useMeasuredHeight = (ref: RefObject<HTMLElement | null>, active: boolean): number => {
  const [height, setHeight] = useState(0)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element || !active) {
      return
    }
    const update = () => {
      setHeight(Math.round(element.getBoundingClientRect().height))
    }
    update()
    if (typeof ResizeObserver !== 'function') {
      return
    }
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => {
      observer.disconnect()
    }
  }, [ref, active])
  return height
}

/**
 * The dock: the tab `Wishes` when the port reads a part `agent`, and the tab `Problems` when it reads a part
 * `problems`. With neither part, no dock. The selected tab is state of the page; the first tab is selected at the load.
 * While the dock is open, the handle `Dock height` is above it.
 */
const BottomDock = ({ port, input, selection, height, folded, onHeight, onFold }: BottomDockProps) => {
  const frame = useRef<HTMLDivElement>(null)
  const windowHeight = useWindowHeight()
  const hasAgent = usePart(port, 'agent') !== undefined
  const hasProblems = usePart(port, PROBLEMS_ID) !== undefined
  const problems = useProblems(port)
  const [tab, setTab] = useState('wishes')
  const tabs: DockTab[] = [
    ...(hasAgent ?
      [{ id: 'wishes', label: 'Wishes', panel: <WishTool port={port} input={input} selection={selection} /> }]
    : []),
    ...(hasProblems ?
      [
        {
          id: 'problems',
          label: 'Problems',
          after: <ProblemCounts {...countProblems(problems)} />,
          panel: <ProblemsPanel problems={problems} />,
        },
      ]
    : []),
  ]
  const measured = useMeasuredHeight(frame, height === undefined && !folded && tabs.length > 0)
  if (tabs.length === 0) {
    return null
  }
  const selected = tabs.some((item) => item.id === tab) ? tab : tabs[0].id
  const clamped = clampDockHeight(height ?? measured, windowHeight)
  return (
    <>
      {!folded && (
        <Splitter
          label='Dock height'
          orientation='horizontal'
          direction={-1}
          value={clamped}
          min={clampDockHeight(0, windowHeight)}
          max={clampDockHeight(Infinity, windowHeight)}
          onChange={onHeight}
          onReset={() => {
            onHeight(undefined)
          }}
        />
      )}
      <div ref={frame} className='shrink-0'>
        <Dock
          tabs={tabs}
          selected={selected}
          onSelect={setTab}
          folded={folded}
          onFold={onFold}
          {...(height === undefined ? {} : { height: clamped })}
        />
      </div>
    </>
  )
}

/**
 * One column: the pictures of the views, the main area, then the dock.
 */
export const Page = ({ port, input, views, productViews }: PageProps) => {
  const [layout, setLayout] = usePageLayout()
  const [selection, setSelection] = useState<readonly string[]>([])
  const [open, setOpen] = useState<OpenType>()
  const root = useRef<HTMLDivElement>(null)
  const closed = useRef<Id | undefined>(undefined)

  // After a close, the focus goes to the button of the type, else to the entity list.
  useLayoutEffect(() => {
    if (open === undefined && closed.current !== undefined) {
      const component = closed.current
      closed.current = undefined
      const button = Array.from(root.current?.querySelectorAll<HTMLElement>('[data-type-button]') ?? []).find(
        (element) => element.dataset.typeButton === component,
      )
      ;(button ?? root.current?.querySelector<HTMLElement>('nav'))?.focus()
    }
  }, [open])

  const onOpen = (next: OpenType | undefined) => {
    if (next === undefined) {
      closed.current = open?.component
    }
    setOpen(next)
  }
  return (
    <div ref={root} className='flex h-screen flex-col'>
      {port && <Renderer port={port} input={input} views={views} />}
      {port && <ScriptFault port={port} input={input} />}
      {port ?
        <Content
          port={port}
          input={input}
          productViews={productViews}
          selection={selection}
          onSelection={setSelection}
          open={open}
          onOpen={onOpen}
        />
      : <main className='min-h-0 flex-1 overflow-y-auto'>
          <ZeroState label='Workbench' message='Nothing to show yet.' />
        </main>
      }
      {port && (
        <BottomDock
          port={port}
          input={input}
          selection={selection}
          height={layout.dockHeight}
          folded={layout.dockFolded}
          onHeight={(dockHeight) => {
            setLayout({ dockHeight })
          }}
          onFold={(dockFolded) => {
            setLayout({ dockFolded })
          }}
        />
      )}
    </div>
  )
}
