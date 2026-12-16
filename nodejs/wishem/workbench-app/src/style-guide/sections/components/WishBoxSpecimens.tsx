import type { PackageRequest, RunRequest } from '@thrashplay/wishem-agent/wishes'
import { Dock } from '../../../components/Dock.js'
import { PackageApproval, type PackageApprovalProps } from '../../../components/PackageApproval.js'
import { UndoCheck } from '../../../components/UndoCheck.js'
import { WishDock, type WishDockProps } from '../../../components/WishDock.js'
import { WishTurn, type WishTurnProps } from '../../../components/WishTurn.js'
import { Specimen } from '../../Specimen.js'

const noop = () => undefined

const HTML =
  '<img src=x onerror="window.injected=1"> <script>window.injected=2</script> **bold** <a href="https://example.com">link</a>'

const turn = (extra: Partial<WishTurnProps>): WishTurnProps => ({
  wish: 'make the color fill flicker',
  status: 'done',
  tools: [],
  changes: 0,
  undone: false,
  ...extra,
})

const answered = turn({
  changes: 2,
  answer: {
    text: 'The color fill flickers.',
    changes: [
      { target: 'product', text: 'The script Color picks a warm color two times a second.' },
      { target: 'workbench', text: 'The title of the workbench shows the new name.' },
    ],
    assumptions: ['Two times a second.'],
  },
})

const request: PackageRequest = {
  seq: 7,
  name: 'simplex-noise',
  range: '^4.0.0',
  side: 'product',
  version: '4.0.3',
  size: 108215,
  dependencies: 0,
  installScript: false,
  status: 'waiting',
}

const runRequest: RunRequest = {
  seq: 9,
  kind: 'run',
  stage: 'Generate',
  file: 'assets/ship.png',
  price: 0.02,
  status: 'waiting',
}

const LONG_NAME = '@twin-digital/a-package-with-a-very-long-name-that-has-to-wrap-in-a-narrow-column'

const approval = (extra: Partial<PackageApprovalProps> = {}): PackageApprovalProps => ({
  request,
  onAllow: noop,
  onDeny: noop,
  ...extra,
})

const waitingTurn = (extra: Partial<WishTurnProps> = {}) =>
  turn({
    wish: 'make the color fill change with smooth noise',
    status: 'running',
    tools: ['guide', 'query', 'addPackage'],
    requests: [request],
    approval: { onAllow: noop, onDeny: noop },
    ...extra,
  })

const FORMATTED = [
  '## What changed',
  'The **Board** view now has *140-pixel* cells. The field `cell.size` holds the new size.',
  '- The grid uses columns and rows:\n  - 3 columns\n  - 3 rows\n- The turn line is **36 pixels**.',
  '1. Open the page.\n2. Press `Restart`.',
  '> The board stays at the top left.',
  '```ts\nexport const cellSize = 140 // a long line of code scrolls inside its block, never the page\n```',
  'See [the guide](https://example.com/guide), [a mail address](mailto:a@example.com), and ![a picture](https://example.com/a.png).',
  '<b>HTML</b> shows as text.',
].join('\n\n')

const formatted = turn({ reply: FORMATTED, changes: 0 })

const working = turn({ wish: 'add a score', status: 'running', tools: ['query', 'writeScript'] })

const dock = (extra: Partial<WishDockProps>): WishDockProps => ({
  turns: [],
  working: false,
  canUndo: false,
  undoBusy: false,
  boxKey: 0,
  draft: '',
  onSend: noop,
  onStop: noop,
  onUndo: noop,
  ...extra,
})

const framed = (props: WishDockProps) => (
  <Dock
    tabs={[{ id: 'wishes', label: 'Wishes', panel: <WishDock {...props} /> }]}
    selected='wishes'
    onSelect={noop}
    folded={false}
    onFold={noop}
  />
)

const check = {
  items: ['product: scripts/Count.ts', 'the model of the product'],
  onUndoAll: noop,
  onCancel: noop,
}

const manyItems = Array.from({ length: 30 }, (_, index) => `product: scripts/Script${String(index + 1)}.ts`)
const manyTurns = Array.from({ length: 30 }, (_, index) => ({
  key: `turn-${String(index)}`,
  ...turn({ wish: `wish ${String(index + 1)}`, reply: `reply ${String(index + 1)}`, changes: 1 }),
}))

/**
 * The wish turn, the undo check, and the wish dock in each state.
 */
export const WishBoxSpecimens = () => (
  <div className='grid items-start gap-4 min-[900px]:grid-cols-2'>
    <Specimen label='Wish turn, working'>
      <div className='p-3'>
        <WishTurn {...working} />
      </div>
    </Specimen>
    <Specimen label='Wish turn, no tool yet'>
      <div className='p-3'>
        <WishTurn {...turn({ status: 'running' })} />
      </div>
    </Specimen>
    <Specimen label='Wish turn, reply'>
      <div className='p-3'>
        <WishTurn {...answered} />
      </div>
    </Specimen>
    <Specimen label='Wish turn, reply with no tags'>
      <div className='p-3'>
        <WishTurn {...turn({ reply: 'Done.', changes: 2 })} />
      </div>
    </Specimen>
    <Specimen label='Wish turn, stopped'>
      <div className='p-3'>
        <WishTurn {...turn({ wish: 'wait', status: 'stopped', changes: 1 })} />
      </div>
    </Specimen>
    <Specimen label='Wish turn, failed'>
      <div className='p-3'>
        <WishTurn
          {...turn({
            status: 'failed',
            problem:
              'The Claude command is not installed, so the agent cannot work. Install Claude Code, log in with "claude auth login", and send the wish again.',
          })}
        />
      </div>
    </Specimen>
    <Specimen label='Wish turn, undone'>
      <div className='p-3'>
        <WishTurn {...answered} undone />
      </div>
    </Specimen>
    <Specimen label='Wish turn, formatted reply'>
      <div className='p-3'>
        <WishTurn {...formatted} />
      </div>
    </Specimen>
    <Specimen label='Wish turn, formatted reply, narrow'>
      <div className='w-[320px] p-3'>
        <WishTurn {...formatted} />
      </div>
    </Specimen>
    <Specimen label='Wish turn, reply that is not complete'>
      <div className='p-3'>
        <WishTurn {...turn({ reply: 'The code so far:\n\n```ts\nexport const cellSize =' })} />
      </div>
    </Specimen>
    <Specimen label='Wish turn, text with HTML'>
      <div className='p-3'>
        <WishTurn
          {...turn({
            wish: HTML,
            changes: 1,
            answer: { text: HTML, changes: [{ target: 'product', text: HTML }], assumptions: [HTML] },
          })}
        />
      </div>
    </Specimen>
    <Specimen label='Package request'>
      <div className='p-3'>
        <PackageApproval {...approval()} />
      </div>
    </Specimen>
    <Specimen label='Package request, install script'>
      <div className='p-3'>
        <PackageApproval
          {...approval({
            request: { ...request, name: 'sharp', side: 'workbench', range: 'latest', size: null, installScript: true },
          })}
        />
      </div>
    </Specimen>
    <Specimen label='Package request, answering'>
      <div className='p-3'>
        <PackageApproval {...approval({ answering: 'allow' })} />
      </div>
    </Specimen>
    <Specimen label='Package request, refused'>
      <div className='p-3'>
        <PackageApproval {...approval({ problem: 'Not answered. The connection ended before an answer.' })} />
      </div>
    </Specimen>
    <Specimen label='Package request, not connected'>
      <div className='p-3'>
        <PackageApproval {...approval({ disabledReason: 'Not connected' })} />
      </div>
    </Specimen>
    <Specimen label='Wish turn, waiting for you'>
      <div className='p-3'>
        <WishTurn {...waitingTurn()} />
      </div>
    </Specimen>
    <Specimen label='Wish turn, waiting for you, narrow'>
      <div className='w-[320px] p-3'>
        <WishTurn
          {...waitingTurn({
            requests: [{ ...request, name: LONG_NAME, range: '^1234567890.1234567890.1234567890', size: 2500000 }],
          })}
        />
      </div>
    </Specimen>
    <Specimen label='Wish turn, answered requests'>
      <div className='p-3'>
        <WishTurn
          {...answered}
          requests={[
            { ...request, seq: 1, name: 'typed', version: '1.0.0', status: 'allowed' },
            { ...request, seq: 2, name: 'with-script', version: '1.0.0', status: 'denied' },
            { ...request, seq: 3, name: 'slow-package', side: 'workbench', version: '2.1.0', status: 'expired' },
            { ...request, seq: 4, name: 'last-package', version: '3.0.0', status: 'stopped' },
          ]}
        />
      </div>
    </Specimen>
    <Specimen label='Run request'>
      <div className='p-3'>
        <PackageApproval {...approval({ request: runRequest })} />
      </div>
    </Specimen>
    <Specimen label='Run request, no price'>
      <div className='p-3'>
        <PackageApproval {...approval({ request: { ...runRequest, price: null } })} />
      </div>
    </Specimen>
    <Specimen label='Wish turn, answered run request'>
      <div className='p-3'>
        <WishTurn {...answered} requests={[{ ...runRequest, status: 'allowed' }]} />
      </div>
    </Specimen>
    <Specimen label='Undo check'>
      <div className='p-3'>
        <UndoCheck {...check} />
      </div>
    </Specimen>
    <Specimen label='Wish dock, empty'>{framed(dock({}))}</Specimen>
    <Specimen label='Wish dock, working'>
      {framed(
        dock({
          turns: [
            { key: 'a', ...answered },
            { key: 'b', ...working },
          ],
          working: true,
          draft: 'add a score',
        }),
      )}
    </Specimen>
    <Specimen label='Wish dock, undo pending'>
      {framed(
        dock({
          turns: [{ key: 'a', ...answered }],
          undoBusy: true,
          check: { ...check, busy: true },
        }),
      )}
    </Specimen>
    <Specimen label='Wish dock, not connected'>{framed(dock({ disabledReason: 'Not connected' }))}</Specimen>
    <Specimen label='Wish dock, long check'>
      {framed(dock({ turns: manyTurns, canUndo: true, check: { ...check, items: manyItems } }))}
    </Specimen>
    <Specimen label='Wish dock, long check, narrow'>
      <div className='w-[320px]'>
        {framed(dock({ turns: manyTurns, canUndo: true, minLines: 1, check: { ...check, items: manyItems } }))}
      </div>
    </Specimen>
    <Specimen label='Wish dock, long conversation'>{framed(dock({ turns: manyTurns, canUndo: true }))}</Specimen>
    <Specimen label='Wish dock, narrow'>
      <div className='w-[320px]'>
        {framed(
          dock({
            turns: [{ key: 'a', ...turn({ wish: 'wait', status: 'stopped', changes: 1 }) }],
            canUndo: true,
            check,
            minLines: 1,
          }),
        )}
      </div>
    </Specimen>
  </div>
)
