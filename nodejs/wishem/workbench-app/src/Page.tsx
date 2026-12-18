import type { ConstructList } from '@thrashplay/wishem-construct-manager'
import { Renderer, type InputPort, type ViewTable } from '@thrashplay/wishem-renderer-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import {
  PRODUCT_ASSET_FILES_ID,
  PROBLEMS_ID,
  readAssetFilesPart,
  type CodePart,
  type Id,
  type Model,
  type ProductProblem,
} from '@thrashplay/wishem-core'
import { Dock, type DockTab } from './components/Dock.js'
import { countProblems } from './components/problem-order.js'
import { entityScope, START_VIEW, type ProblemScope, type ProblemView } from './components/problem-view.js'
import { ProblemCounts } from './components/ProblemCounts.js'
import { problemPlace, type PlaceResult } from './components/problem-place.js'
import { ProblemsPanel } from './components/ProblemsPanel.js'
import type { PanelModel } from './components/ProductPanel.js'
import type { Reveal } from './components/reveal.js'
import { StageControls } from './components/StageControls.js'
import { Badge, Splitter, Tabs, ZeroState } from '@thrashplay/wishem-ui'
import { PagePartsContext } from './tools/page-parts.js'
import type { PagePort } from './tools/page-port.js'
import { readCodeTab, sessionStore, type CodeTab } from './tools/code-tab.js'
import { ComponentTypeTool } from './tools/ComponentTypeTool.js'
import { ImageTabTool } from './tools/ImageTabTool.js'
import { PaidPortContext, paidViews } from './tools/paid-views.js'
import { PackagesTool } from './tools/PackagesTool.js'
import { ProductTool } from './tools/ProductTool.js'
import type { ProductViews } from './tools/product-views.js'
import { ChangeUndoTool } from './tools/ChangeUndoTool.js'
import { ScriptFault } from './tools/ScriptFault.js'
import { RunTool } from './tools/RunTool.js'
import { SettingsTool } from './tools/SettingsTool.js'
import { useProblems } from './tools/problem-sources.js'
import { failedRunMessage, useRunProblems, withRunFailure } from './tools/run-problems.js'
import { NO_PORT } from './tools/script-fault.js'
import { useViewProblems } from './tools/view-problems.js'
import type { ViewFailures } from './view-failures.js'
import { WishTool } from './tools/WishTool.js'
import { usePart } from './tools/use-part.js'
import { useQuestionWaiting } from './tools/use-question-waiting.js'
import { useStageLink, type StageState } from './tools/use-stage-link.js'
import { clampDockHeight, clampPanelWidth, RUN_AREA_DEFAULT, type PageLayout } from './layout-store.js'
import { nextSeenTools, readSeenTools, writeSeenTools } from './seen-tools.js'
import { usePageLayout } from './use-page-layout.js'
import { useWideLayout } from './use-wide-layout.js'
import {
  GAME_TAB,
  PACKAGES_TAB,
  SETTINGS_TAB,
  tabItems,
  workbenchTabs,
  type ImageTab,
  type ToolTab,
  type WorkbenchTabs,
} from './workbench-tabs.js'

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
   * The component types with a built-in view. Their entities draw in the app bar line.
   */
  builtInTypes: ReadonlySet<Id>
  /**
   * The React views of the product, for the stage.
   */
  productViews: ProductViews | undefined
  /**
   * The views of the product that fail now. No value gives no row of a view that throws.
   */
  viewFailures?: ViewFailures
}

/**
 * The component type panel that is open.
 */
interface OpenType {
  target: PanelModel
  type: Id
  /**
   * The component of the inspector that opened the type. Only the origin `component` has one.
   */
  component?: Id
  origin: 'component' | 'new' | 'problem' | 'list' | 'stage'
  /**
   * A count. Each new value selects the tab `Code` and moves the focus to `New view`.
   */
  code?: number
}

interface BelowProps {
  port: PagePort
  input: InputPort | undefined
  stage: StageState
  selection: readonly string[]
  onSelection: (selection: readonly string[]) => void
  open: OpenType | undefined
  onOpen: (open: OpenType | undefined) => void
  onEditImage: (asset: Id, stage?: Id) => void
  problems: readonly ProductProblem[]
  reveal: Reveal | undefined
  closeGuard: { current?: (next: () => void) => void }
  /**
   * The last pick of the stage. A new `n` selects `entity` in the product panel.
   */
  pick: { n: number; entity: Id } | undefined
  /**
   * Called by the button `Show problems` of the product panel.
   */
  onShowProblems: () => void
  /**
   * The place of the tab `Code` that a reload kept. It applies to the panel that opens with the page.
   */
  restore: CodeTab | undefined
  /**
   * The last press of `Go to New component type`. A new `n` opens the form of `New component type`.
   */
  newTypeRequest: { n: number } | undefined
}

/**
 * The product panel when the port reads a part `product`, and the zero state when it does not. An open component
 * type panel shows after the product panel, which stays mounted and hidden.
 */
const Below = ({
  port,
  input,
  stage,
  selection,
  onSelection,
  open,
  onOpen,
  onEditImage,
  problems,
  reveal,
  closeGuard,
  pick,
  onShowProblems,
  restore,
  newTypeRequest,
}: BelowProps) =>
  usePart(port, 'product') === undefined ?
    <ZeroState label='Workbench' message='Nothing to show yet.' />
  : <>
      <div hidden={open !== undefined}>
        <ProductTool
          port={port}
          input={input}
          stage={stage}
          onSelection={onSelection}
          onOpenType={onOpen}
          onEditImage={onEditImage}
          problems={problems}
          onShowProblems={onShowProblems}
          {...(reveal && { reveal })}
          {...(pick && { pick })}
          {...(newTypeRequest && { newTypeRequest })}
        />
      </div>
      {open && (
        <ComponentTypeTool
          port={port}
          input={input}
          stage={stage}
          target={open.target}
          type={open.type}
          selection={selection}
          problems={problems}
          {...(reveal && { reveal })}
          {...(restore !== undefined && { restore })}
          {...(open.code !== undefined && { code: open.code })}
          closeGuard={closeGuard}
          onClose={() => {
            onOpen(undefined)
          }}
        />
      )}
    </>

/**
 * The width of the handle `Panel width` in pixels.
 */
const HANDLE_WIDTH = 8

const PRODUCT_PREFIX = 'product:'

interface ContentProps extends BelowProps {
  views: ViewTable
  tools: readonly ToolTab[]
  images: readonly ImageTab[]
  onCloseImage: (asset: Id) => void
  /**
   * The id of the selected tab of the left column.
   */
  tab: string
  productViews: ProductViews | undefined
  layout: PageLayout
  onLayout: (change: Partial<Omit<PageLayout, 'version'>>) => void
  /**
   * Gets the entity ID of each Alt+click on the stage.
   */
  onPick: (entity: Id) => void
  /**
   * The entity ID that the stage outlines.
   */
  outline: Id | undefined
  /**
   * The product entity ID of the first item of the selection, with no regard to the outline toggle.
   */
  selected: Id | undefined
  /**
   * Gets the type ID of a press of `Go to New view of <type>` on the stage.
   */
  onGoToView: (type: Id) => void
  /**
   * Called by a press of `Go to New component type` on the stage.
   */
  onGoToNewType: () => void
}

/**
 * The width in pixels of the element of the ref while `active`. Follows its size when the browser has
 * `ResizeObserver`, and the `resize` event of the window.
 */
const useMeasuredWidth = (ref: RefObject<HTMLElement | null>, active: boolean): number => {
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element || !active) {
      return
    }
    const update = () => {
      setWidth(Math.round(element.getBoundingClientRect().width))
    }
    update()
    window.addEventListener('resize', update)
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : undefined
    observer?.observe(element)
    return () => {
      window.removeEventListener('resize', update)
      observer?.disconnect()
    }
  }, [ref, active])
  return width
}

/**
 * The tabs of the left column (`Game`, one for each tool, `Packages`, and `Settings`), with the run area beside them
 * when the port reads a part `constructs`.
 */
const Content = ({
  port,
  input,
  stage,
  views,
  tools,
  images,
  onCloseImage,
  tab,
  productViews,
  selection,
  onSelection,
  open,
  onOpen,
  onEditImage,
  problems,
  reveal,
  closeGuard,
  onShowProblems,
  restore,
  newTypeRequest,
  layout,
  onLayout,
  pick,
  onPick,
  outline,
  selected,
  onGoToView,
  onGoToNewType,
}: ContentProps) => {
  const constructs = usePart(port, 'constructs') as ConstructList | undefined
  const hasRun = constructs !== undefined
  const wide = useWideLayout()
  const main = useRef<HTMLElement>(null)
  const mainWidth = useMeasuredWidth(main, hasRun && wide)
  const larger = hasRun && wide && layout.largerStage
  const widthRange = { min: clampPanelWidth(0, mainWidth), max: clampPanelWidth(Infinity, mainWidth) }
  const panelValue = clampPanelWidth(layout.panelWidth ?? mainWidth - RUN_AREA_DEFAULT - HANDLE_WIDTH, mainWidth)
  const setWidth = hasRun && wide && !larger && layout.panelWidth !== undefined
  const items = tabItems(tools, images, onCloseImage)
  const panels = {
    [GAME_TAB]: (
      <Below
        port={port}
        input={input}
        stage={stage}
        selection={selection}
        onSelection={onSelection}
        open={open}
        onOpen={onOpen}
        onEditImage={onEditImage}
        problems={problems}
        reveal={reveal}
        closeGuard={closeGuard}
        pick={pick}
        onShowProblems={onShowProblems}
        restore={restore}
        newTypeRequest={newTypeRequest}
      />
    ),
    ...Object.fromEntries(
      images.map(({ id }) => [
        id,
        <ImageTabTool
          key={id}
          port={port}
          input={input}
          views={views}
          asset={id}
          stage={layout.images?.find((image) => image.asset === id)?.stage}
          onStage={(stage) => {
            onLayout({
              images: layout.images?.map((image) => (image.asset === id ? { asset: id, stage } : image)),
            })
          }}
          fill={wide}
        />,
      ]),
    ),
    ...Object.fromEntries(
      tools.map(({ id }) => [
        id,
        // `translate` makes the box the containing block of `fixed` and `absolute` elements of a view.
        <div key={id} className='relative min-h-full [translate:0]'>
          <Renderer port={port} input={input} views={views} entities={[id]} />
        </div>,
      ]),
    ),
    [PACKAGES_TAB]: <PackagesTool port={port} input={input} />,
    [SETTINGS_TAB]: <SettingsTool />,
  }
  const panel = (
    <div
      key='panel'
      data-column='left'
      hidden={larger}
      {...(setWidth && { style: { width: panelValue } })}
      className={`min-w-0 ${setWidth ? 'shrink-0' : 'flex-1'}${wide ? ' flex min-h-0 flex-col' : ''}`}
    >
      <Tabs
        label='Workbench'
        more='More'
        fill={wide}
        items={items}
        panels={panels}
        selected={tab}
        onSelect={(next) => {
          onLayout({ tab: next })
        }}
      />
    </div>
  )
  const fixed = wide && !larger && layout.panelWidth === undefined
  const handle = hasRun && wide && !larger && (
    <Splitter
      key='handle'
      label='Panel width'
      orientation='vertical'
      value={panelValue}
      min={widthRange.min}
      max={Math.max(widthRange.min, widthRange.max)}
      onChange={(panelWidth) => {
        onLayout({ panelWidth })
      }}
      onReset={() => {
        onLayout({ panelWidth: undefined })
      }}
    />
  )
  const run = (
    <aside
      key='run'
      aria-label='Run'
      {...(fixed && { style: { width: RUN_AREA_DEFAULT } })}
      className={`flex flex-col border-b border-line p-4 min-[1200px]:overflow-y-auto min-[1200px]:border-b-0 ${wide && !fixed ? 'min-w-0 flex-1' : 'shrink-0'} ${larger ? '' : 'min-[1200px]:border-l'}`}
    >
      <StageControls
        {...(wide && {
          larger: {
            pressed: layout.largerStage,
            onPress: (largerStage: boolean) => {
              onLayout({ largerStage })
            },
          },
        })}
        outline={!layout.hideOutline}
        onOutline={(shown) => {
          onLayout({ hideOutline: !shown })
        }}
      />
      <RunTool
        port={port}
        input={input}
        productViews={productViews}
        stage={stage}
        {...(outline !== undefined && { outline })}
        {...(selected !== undefined && { selected })}
        onGoToView={onGoToView}
        onGoToNewType={onGoToNewType}
        onPick={onPick}
      />
    </aside>
  )
  return (
    <main
      ref={main}
      className='flex min-h-48 flex-1 flex-col overflow-y-auto min-[1200px]:flex-row min-[1200px]:overflow-hidden'
    >
      {!hasRun ?
        panel
      : wide ?
        [panel, handle, run]
      : [run, panel]}
    </main>
  )
}

interface BottomDockProps {
  port: PagePort
  input: InputPort | undefined
  selection: readonly string[]
  /**
   * The joined list of the problems of the page.
   */
  problems: readonly ProductProblem[]
  onGoTo: (problem: ProductProblem) => PlaceResult
  /**
   * The filters and the sort of the problems panel. The page keeps them.
   */
  problemView: ProblemView
  onProblemView: (view: ProblemView) => void
  scope: ProblemScope
  /**
   * Pixels. No value: the maximum height `--dock-max-height`.
   */
  height: number | undefined
  folded: boolean
  onHeight: (height: number | undefined) => void
  onFold: (folded: boolean) => void
  /**
   * A count. Each change selects the tab `Problems`, opens the dock, and moves the focus to the tab.
   */
  showProblems: number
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

const QUESTION_TITLE = 'Question waits - '

/**
 * Puts `Question waits - ` before the title of the browser tab while `active`.
 */
const useQuestionTitle = (active: boolean) => {
  useEffect(() => {
    if (!active) {
      return
    }
    const base = document.title
    document.title = `${QUESTION_TITLE}${base}`
    return () => {
      document.title = base
    }
  }, [active])
}

/**
 * The dock: the tab `Wishes` when the port reads a part `agent`, and the tab `Problems` when it reads a part
 * `problems`. With neither part, no dock. The selected tab is state of the page; the first tab is selected at the load.
 * While the dock is open, the handle `Dock height` is above it. While a question waits, the tab `Wishes` shows the
 * badge `Question waits` and the title of the browser tab starts with `Question waits - `.
 */
const BottomDock = ({
  port,
  input,
  selection,
  problems,
  onGoTo,
  problemView,
  onProblemView,
  scope,
  height,
  folded,
  onHeight,
  onFold,
  showProblems,
}: BottomDockProps) => {
  const frame = useRef<HTMLDivElement>(null)
  const windowHeight = useWindowHeight()

  const hasAgent = usePart(port, 'agent') !== undefined
  const questionWaits = useQuestionWaiting(port)
  useQuestionTitle(questionWaits)
  const hasProblems = usePart(port, PROBLEMS_ID) !== undefined
  const [tab, setTab] = useState('wishes')
  const seenShow = useRef(showProblems)
  const focusTab = useRef(false)
  useEffect(() => {
    if (showProblems !== seenShow.current) {
      seenShow.current = showProblems
      focusTab.current = true
      setTab('problems')
      onFold(false)
    }
  }, [showProblems, onFold])
  useLayoutEffect(() => {
    if (focusTab.current && tab === 'problems') {
      focusTab.current = false
      Array.from(frame.current?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])
        .find((item) => item.textContent.startsWith('Problems'))
        ?.focus()
    }
  })
  const tabs: DockTab[] = [
    ...(hasAgent ?
      [
        {
          id: 'wishes',
          label: 'Wishes',
          ...(questionWaits && { after: <Badge variant='warning'>Question waits</Badge> }),
          panel: <WishTool port={port} input={input} selection={selection} />,
        },
      ]
    : []),
    ...(hasProblems ?
      [
        {
          id: 'problems',
          label: 'Problems',
          after: <ProblemCounts {...countProblems(problems)} />,
          panel: (
            <ProblemsPanel
              problems={problems}
              onGoTo={onGoTo}
              view={problemView}
              onView={onProblemView}
              scope={scope}
            />
          ),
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

const getSessionStorage = (): Storage | undefined => {
  try {
    return window.sessionStorage
  } catch {
    return undefined
  }
}

const NO_TABS: WorkbenchTabs = { bar: [], tools: [], images: [] }

/**
 * The selected tab of the left column: the stored tab while it exists, else `Game`.
 * A tool tab that is new in the browser tab session takes the selection. A tool tab that leaves while it is selected
 * gives `Game`.
 */
const useSelectedTab = (
  model: Model | undefined,
  tools: readonly ToolTab[],
  images: readonly ImageTab[],
  stored: string | undefined,
  onTab: (tab: string) => void,
): string => {
  const shown = useRef(new Set<string>())

  useEffect(() => {
    if (!model) {
      return
    }
    const gone = stored !== undefined && shown.current.has(stored) && !tools.some(({ id }) => id === stored)
    tools.forEach(({ id }) => shown.current.add(id))
    const storage = getSessionStorage()
    const { seen, select } = nextSeenTools(
      tools,
      readSeenTools(storage),
      model.entities.map(({ id }) => id),
    )
    writeSeenTools(storage, seen)
    const next = select ?? (gone ? GAME_TAB : undefined)
    if (next !== undefined) {
      onTab(next)
    }
  }, [model, tools, stored, onTab])

  const exists = [GAME_TAB, PACKAGES_TAB, SETTINGS_TAB, ...[...tools, ...images].map(({ id }) => id)]
  return stored !== undefined && exists.includes(stored) ? stored : GAME_TAB
}

/**
 * One column: the app bar line (at most 30 percent of the window height, scrolls both ways), the main area (at least
 * 12rem), then the dock.
 */
export const Page = ({ port, input, views, builtInTypes, productViews, viewFailures }: PageProps) => {
  const [layout, setLayout] = usePageLayout()
  const constructs = usePart(port ?? NO_PORT, 'constructs') as ConstructList | undefined
  const stage = useStageLink('play', constructs?.constructs.play)
  const model = usePart(port ?? NO_PORT, 'store') as Model | undefined
  const product = usePart(port ?? NO_PORT, 'product') as Model | undefined
  const productPaths = usePart(port ?? NO_PORT, PRODUCT_ASSET_FILES_ID)
  const opened = layout.images
  const { bar, tools, images } = useMemo(
    () =>
      model ?
        workbenchTabs(views, model, builtInTypes, {
          images: opened ?? [],
          product,
          files: readAssetFilesPart(productPaths),
        })
      : NO_TABS,
    [views, model, builtInTypes, opened, product, productPaths],
  )
  // Each view gets the money check of `paidSend`.
  const checked = useMemo(() => paidViews(views), [views])
  const onTab = useCallback(
    (tab: string) => {
      setLayout({ tab })
    },
    [setLayout],
  )
  const tab = useSelectedTab(model, tools, images, layout.tab, onTab)

  // The tab of an asset that leaves the model closes.
  useEffect(() => {
    const assets = new Set(product?.assets.map(({ id }) => id))
    const gone = product ? (opened ?? []).filter(({ asset }) => !assets.has(asset)) : []
    if (gone.length > 0) {
      setLayout({
        images: opened?.filter((image) => !gone.includes(image)),
        ...(gone.some(({ asset }) => asset === layout.tab) && { tab: GAME_TAB }),
      })
    }
  }, [product, opened, layout.tab, setLayout])

  const focusImage = useRef<Id>(undefined)
  const onEditImage = useCallback(
    (asset: Id, stage?: Id) => {
      focusImage.current = asset
      const list = opened ?? []
      const image = { asset, ...(stage !== undefined && { stage }) }
      setLayout({
        tab: asset,
        images:
          list.some((each) => each.asset === asset) ?
            list.map((each) => (each.asset === asset && stage !== undefined ? image : each))
          : [...list, image],
      })
    },
    [opened, setLayout],
  )
  const onCloseImage = (asset: Id) => {
    setLayout({ images: opened?.filter((image) => image.asset !== asset) })
  }

  const [selection, setSelection] = useState<readonly string[]>([])
  const [problemView, setProblemView] = useState<ProblemView>(START_VIEW)
  const [restore, setRestore] = useState(() => readCodeTab(sessionStore()))
  const [open, setOpen] = useState<OpenType | undefined>(
    restore && { target: restore.target, type: restore.type, origin: 'component' },
  )
  const [reveal, setReveal] = useState<Reveal>()
  const closeGuard = useRef<(next: () => void) => void>(undefined)
  const viewRows = useViewProblems(port, productViews, viewFailures)
  const runRows = useRunProblems(port, stage)
  const failure = failedRunMessage(constructs?.constructs.play)
  const joined = useProblems(
    port ?? NO_PORT,
    useMemo(() => [viewRows, runRows], [viewRows, runRows]),
  )
  const problems = useMemo(() => withRunFailure(joined, failure), [joined, failure])
  const productCode = usePart(port ?? NO_PORT, 'product-code') as CodePart | undefined
  const scope = useMemo(() => entityScope(selection, { product, code: productCode }), [selection, product, productCode])
  const revealCount = useRef(0)
  const pickCount = useRef(0)
  const codeCount = useRef(0)
  const newTypeCount = useRef(0)
  const [newTypeRequest, setNewTypeRequest] = useState<{ n: number }>()
  const [pick, setPick] = useState<{ n: number; entity: Id }>()
  const [showProblems, setShowProblems] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const closed = useRef<Pick<OpenType, 'component' | 'origin' | 'type'>>(undefined)

  // After a close, the focus goes to the button of the origin, else to the entity list.
  useLayoutEffect(() => {
    if (open === undefined && closed.current !== undefined) {
      const { component, origin, type } = closed.current
      closed.current = undefined
      const button =
        origin === 'stage' ? root.current?.querySelector<HTMLElement>('[data-stage-next]')
        : origin === 'new' ? root.current?.querySelector<HTMLElement>('[data-new-type]')
        : origin === 'list' ?
          (Array.from(root.current?.querySelectorAll<HTMLElement>('[data-type-row]') ?? []).find(
            (element) => element.dataset.typeRow === type,
          ) ?? root.current?.querySelector<HTMLElement>('[data-new-type]'))
        : Array.from(root.current?.querySelectorAll<HTMLElement>('[data-type-button]') ?? []).find(
            (element) => element.dataset.typeButton === component,
          )
      ;(button ?? root.current?.querySelector<HTMLElement>('nav'))?.focus()
    }
  }, [open])

  // After `Edit image`, the focus goes to the new tab.
  useEffect(() => {
    if (focusImage.current !== undefined && focusImage.current === tab) {
      focusImage.current = undefined
      root.current
        ?.querySelector<HTMLElement>('[role="tablist"][aria-label="Workbench"] [aria-selected="true"]')
        ?.focus()
    }
  }, [tab, images])

  const onOpen = (next: OpenType | undefined) => {
    setRestore(undefined)
    if (next === undefined) {
      closed.current = open && { component: open.component, origin: open.origin, type: open.type }
      setReveal(undefined)
    }
    setOpen(next)
  }
  const goTo = (problem: ProductProblem): PlaceResult => {
    const result = problemPlace(problem, { product, code: productCode })
    if (!result.found) {
      return result
    }
    const { place } = result
    onTab(GAME_TAB)
    revealCount.current += 1
    const n = revealCount.current
    const show = () => {
      setReveal({
        n,
        place,
        severity: problem.severity,
        message: problem.message,
      })
      if (place.kind === 'type' || place.kind === 'code') {
        setOpen({ target: 'product', type: place.componentType, origin: 'problem' })
      } else {
        setOpen(undefined)
      }
    }
    // A go-to into the open type keeps the panel and its drafts. Each other go-to closes it through the check.
    const same =
      (place.kind === 'type' || place.kind === 'code') &&
      open?.target === 'product' &&
      open.type === place.componentType
    if (open === undefined || same || closeGuard.current === undefined) {
      show()
    } else {
      closeGuard.current(show)
    }
    return result
  }
  // An Alt+click on the stage selects the entity in the product panel, after the check of an open type panel.
  const onPick = (entity: Id) => {
    if (product?.entities.some((candidate) => candidate.id === entity) !== true) {
      return
    }
    pickCount.current += 1
    const n = pickCount.current
    const show = () => {
      setReveal(undefined)
      setOpen(undefined)
      onTab(GAME_TAB)
      setPick({ n, entity })
    }
    if (open === undefined || closeGuard.current === undefined) {
      show()
    } else {
      closeGuard.current(show)
    }
  }
  // The button of the stage opens the tab `Code` of the type, after the check of an open panel of another type.
  const onGoToView = (type: Id) => {
    codeCount.current += 1
    const n = codeCount.current
    const show = () => {
      setRestore(undefined)
      setReveal(undefined)
      onTab(GAME_TAB)
      setOpen({ target: 'product', type, origin: 'stage', code: n })
    }
    if (open === undefined || (open.target === 'product' && open.type === type) || closeGuard.current === undefined) {
      show()
    } else {
      closeGuard.current(show)
    }
  }
  // The button of the stage opens the form of `New component type`, after the check of an open panel.
  const onGoToNewType = () => {
    newTypeCount.current += 1
    const n = newTypeCount.current
    const show = () => {
      setReveal(undefined)
      setOpen(undefined)
      onTab(GAME_TAB)
      setNewTypeRequest({ n })
    }
    if (open === undefined || closeGuard.current === undefined) {
      show()
    } else {
      closeGuard.current(show)
    }
  }
  const first = layout.hideOutline ? undefined : selection[0]
  const outline = first?.startsWith(PRODUCT_PREFIX) ? first.slice(PRODUCT_PREFIX.length) : undefined
  const selected = selection[0]?.startsWith(PRODUCT_PREFIX) ? selection[0].slice(PRODUCT_PREFIX.length) : undefined
  return (
    <PaidPortContext value={port}>
      <div ref={root} className='flex h-screen flex-col'>
        {port && (
          // Mounted with no entity too: a renderer writes the view warnings. `translate` contains the fixed elements.
          <div tabIndex={0} className='max-h-[30vh] overflow-auto [translate:0] empty:hidden'>
            <PagePartsContext value={port}>
              <Renderer port={port} input={input} views={checked} entities={bar} />
            </PagePartsContext>
          </div>
        )}
        {port && <ScriptFault port={port} input={input} />}
        {port && <ChangeUndoTool port={port} input={input} />}
        {port ?
          <Content
            port={port}
            input={input}
            stage={stage}
            views={checked}
            tools={tools}
            images={images}
            onCloseImage={onCloseImage}
            onEditImage={onEditImage}
            tab={tab}
            productViews={productViews}
            selection={selection}
            onSelection={setSelection}
            open={open}
            onOpen={onOpen}
            problems={problems}
            reveal={reveal}
            closeGuard={closeGuard}
            onShowProblems={() => {
              setShowProblems((count) => count + 1)
            }}
            restore={restore}
            newTypeRequest={newTypeRequest}
            layout={layout}
            onLayout={setLayout}
            pick={pick}
            onPick={onPick}
            outline={outline}
            selected={selected}
            onGoToView={onGoToView}
            onGoToNewType={onGoToNewType}
          />
        : <main className='min-h-48 flex-1 overflow-y-auto'>
            <ZeroState label='Workbench' message='Nothing to show yet.' />
          </main>
        }
        {port && (
          <BottomDock
            port={port}
            input={input}
            selection={selection}
            problems={problems}
            onGoTo={goTo}
            problemView={problemView}
            onProblemView={setProblemView}
            scope={scope}
            height={layout.dockHeight}
            folded={layout.dockFolded}
            onHeight={(dockHeight) => {
              setLayout({ dockHeight })
            }}
            onFold={(dockFolded) => {
              setLayout({ dockFolded })
            }}
            showProblems={showProblems}
          />
        )}
      </div>
    </PaidPortContext>
  )
}
