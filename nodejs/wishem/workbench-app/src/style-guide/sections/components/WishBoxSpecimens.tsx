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
    <Specimen label='Undo check'>
      <div className='p-3'>
        <UndoCheck {...check} />
      </div>
    </Specimen>
    <Specimen label='Wish dock, empty'>
      <WishDock {...dock({})} />
    </Specimen>
    <Specimen label='Wish dock, working'>
      <WishDock
        {...dock({
          turns: [
            { key: 'a', ...answered },
            { key: 'b', ...working },
          ],
          working: true,
          draft: 'add a score',
        })}
      />
    </Specimen>
    <Specimen label='Wish dock, undo pending'>
      <WishDock
        {...dock({
          turns: [{ key: 'a', ...answered }],
          undoBusy: true,
          check: { ...check, busy: true },
        })}
      />
    </Specimen>
    <Specimen label='Wish dock, not connected'>
      <WishDock {...dock({ disabledReason: 'Not connected' })} />
    </Specimen>
    <Specimen label='Wish dock, long check'>
      <WishDock {...dock({ turns: manyTurns, canUndo: true, check: { ...check, items: manyItems } })} />
    </Specimen>
    <Specimen label='Wish dock, long check, narrow'>
      <div className='w-[320px]'>
        <WishDock {...dock({ turns: manyTurns, canUndo: true, minLines: 1, check: { ...check, items: manyItems } })} />
      </div>
    </Specimen>
    <Specimen label='Wish dock, long conversation'>
      <WishDock {...dock({ turns: manyTurns, canUndo: true })} />
    </Specimen>
    <Specimen label='Wish dock, narrow'>
      <div className='w-[320px]'>
        <WishDock
          {...dock({
            turns: [{ key: 'a', ...turn({ wish: 'wait', status: 'stopped', changes: 1 }) }],
            canUndo: true,
            check,
            minLines: 1,
          })}
        />
      </div>
    </Specimen>
  </div>
)
