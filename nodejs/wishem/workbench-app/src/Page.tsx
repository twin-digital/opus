import type { ConstructList } from '@thrashplay/wishem-construct-manager'
import { Renderer, type InputPort, type ViewTable } from '@thrashplay/wishem-renderer-react'
import { useState } from 'react'
import { ZeroState } from './components/ZeroState.js'
import type { PagePort } from './tools/page-port.js'
import { ProductTool } from './tools/ProductTool.js'
import type { ProductViews } from './tools/product-views.js'
import { ScriptFault } from './tools/ScriptFault.js'
import { RunTool } from './tools/RunTool.js'
import { WishTool } from './tools/WishTool.js'
import { usePart } from './tools/use-part.js'
import { useStageLink, type StageState } from './tools/use-stage-link.js'
import { useWideLayout } from './use-wide-layout.js'

export interface PageProps {
  /** No value before the first link. */
  port: PagePort | undefined
  /** The port for the inputs of the views. No value before the first link. */
  input: InputPort | undefined
  views: ViewTable
  /** The React views of the product, for the stage. */
  productViews: ProductViews | undefined
}

interface BelowProps {
  port: PagePort
  input: InputPort | undefined
  stage: StageState
  onSelection: (selection: readonly string[]) => void
}

/** The product panel when the port reads a part `product`, and the zero state when it does not. */
const Below = ({ port, input, stage, onSelection }: BelowProps) =>
  usePart(port, 'product') === undefined ?
    <ZeroState label='Workbench' message='Nothing to show yet.' />
  : <ProductTool port={port} input={input} stage={stage} onSelection={onSelection} />

interface ContentProps extends Omit<BelowProps, 'stage'> {
  productViews: ProductViews | undefined
}

/** The product panel, with the run area beside it when the port reads a part `constructs`. */
const Content = ({ port, input, productViews, onSelection }: ContentProps) => {
  const constructs = usePart(port, 'constructs') as ConstructList | undefined
  const hasRun = constructs !== undefined
  const stage = useStageLink('play', constructs?.constructs.play)
  const wide = useWideLayout()
  if (!hasRun) {
    return (
      <main className='min-h-0 flex-1 overflow-y-auto'>
        <Below port={port} input={input} stage={stage} onSelection={onSelection} />
      </main>
    )
  }
  const panel = (
    <div key='panel' className='min-w-0 flex-1 min-[1200px]:overflow-y-auto'>
      <Below port={port} input={input} stage={stage} onSelection={onSelection} />
    </div>
  )
  const run = (
    <aside
      key='run'
      aria-label='Run'
      className='shrink-0 border-b border-line p-4 min-[1200px]:w-[672px] min-[1200px]:overflow-y-auto min-[1200px]:border-b-0 min-[1200px]:border-l'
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

interface DockProps {
  port: PagePort
  input: InputPort | undefined
  selection: readonly string[]
}

/** The wish dock when the port reads a part `agent`. */
const Dock = ({ port, input, selection }: DockProps) =>
  usePart(port, 'agent') === undefined ? null : <WishTool port={port} input={input} selection={selection} />

/** One column: the pictures of the views, the main area, then the wish dock. */
export const Page = ({ port, input, views, productViews }: PageProps) => {
  const [selection, setSelection] = useState<readonly string[]>([])
  return (
    <div className='flex h-screen flex-col'>
      {port && <Renderer port={port} input={input} views={views} />}
      {port && <ScriptFault port={port} input={input} />}
      {port ?
        <Content port={port} input={input} productViews={productViews} onSelection={setSelection} />
      : <main className='min-h-0 flex-1 overflow-y-auto'>
          <ZeroState label='Workbench' message='Nothing to show yet.' />
        </main>
      }
      {port && <Dock port={port} input={input} selection={selection} />}
    </div>
  )
}
