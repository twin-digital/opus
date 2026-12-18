import type { CSSProperties } from 'react'
import { Button } from '@thrashplay/wishem-ui'
import { RunBar } from '../../../components/RunBar.js'
import type { RunControl, RunState } from '../../../components/run-bar-types.js'
import {
  GO_TO_NEW_TYPE,
  goToViewName,
  KEYLESS_NOTE,
  NO_TYPE_MESSAGE,
  NO_VIEWS_MESSAGE,
  StageFrame,
} from '../../../components/StageFrame.js'
import { HELD_RUN_REASON } from '../../../tools/run-state.js'
import { StageRefusal } from '../../../components/StageRefusal.js'
import { Forced } from '../../Forced.js'
import { Specimen } from '../../Specimen.js'

const controls = (...names: RunControl[]): ReadonlySet<RunControl> => new Set(names)
const runBarStates = {
  stopped: { status: 'Stopped', enabled: controls('run') },
  starting: { status: 'Starting', enabled: controls('stop') },
  running: {
    status: 'Running',
    enabled: controls('stop', 'pause'),
    readout: { ticks: 412, seconds: '20.60' },
  },
  paused: {
    status: 'Paused',
    enabled: controls('stop', 'resume', 'step', 'back'),
    readout: { ticks: 42, seconds: '2.10' },
  },
  pausedAtStart: {
    status: 'Paused',
    enabled: controls('stop', 'resume', 'step'),
    readout: { ticks: 0, seconds: '0.00' },
  },
  pausedWithFault: {
    status: 'Paused',
    enabled: controls('stop', 'resume', 'back'),
    readout: { ticks: 3, seconds: '0.15' },
  },
  failed: { status: 'Failed', enabled: controls('run') },
  notCorrect: {
    status: 'Stopped',
    enabled: controls(),
    reason: HELD_RUN_REASON,
  },
  noLink: { status: 'Stopped', enabled: controls() },
} satisfies Record<string, RunState>

// The content of a picture stands for a product view: it uses inline styles, not the classes of the workbench.
const ACCENT_BOX: CSSProperties = { height: 180, width: 320, background: 'var(--accent)' }
const COUNT_LINE: CSSProperties = { margin: 0, color: 'var(--fg)' }
const VIEW: CSSProperties = { display: 'contents' }
const MARKED: CSSProperties = { height: 48, width: 120, background: 'var(--accent)' }
const OTHER: CSSProperties = { height: 48, width: 120, background: 'var(--line)' }

const FAULT_LINE = 'The script Color failed at the event time/advance: boom. Correct the script, then press Resume.'
const FAULT_RELOADED_LINE =
  'The script Color failed at the event time/advance: boom. The construct has the new code. Press Resume to continue.'
const REFERENCE_FAULT_LINE =
  'The script Painter failed at the event time/advance: The reference "target" is not valid: no component has the ID c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a. Select a different component, or repair the target, then press Resume.'
const FAILED_RELOAD_LINE =
  "The scripts cannot be loaded again: Count.ts: the code file cannot be loaded: SyntaxError: Unexpected token '}'. The construct runs the earlier code."

/**
 * The button of the run bar, the run bar, and the stage frame. The stage frame scales a larger picture down, to a
 * factor of 0.5 at the least, and scrolls a picture that is still larger. The picture is the coordinate space of each
 * positioned element, and the frame clips it.
 */
export const RunControls = () => (
  <>
    <Specimen label='Button'>
      <div className='p-4'>
        <Button>Step</Button>
      </div>
    </Specimen>
    <Specimen label='Button, maker'>
      <div className='p-4'>
        <Button variant='maker'>Run</Button>
      </div>
    </Specimen>
    <Specimen label='Button, disabled'>
      <div className='p-4'>
        <Button disabled>Step</Button>
      </div>
    </Specimen>
    <Specimen label='Run bar, stopped'>
      <div className='p-4'>
        <RunBar state={runBarStates.stopped} />
      </div>
    </Specimen>
    <Specimen label='Run bar, model not correct'>
      <div className='p-4'>
        <RunBar state={runBarStates.notCorrect} />
      </div>
    </Specimen>
    <Specimen label='Run bar, starting'>
      <div className='p-4'>
        <RunBar state={runBarStates.starting} busy='stop' />
      </div>
    </Specimen>
    <Specimen label='Run bar, running'>
      <div className='p-4'>
        <RunBar state={runBarStates.running} />
      </div>
    </Specimen>
    <Specimen label='Run bar, paused'>
      <div className='p-4'>
        <RunBar state={runBarStates.paused} />
      </div>
    </Specimen>
    <Specimen label='Run bar, paused at the start'>
      <div className='p-4'>
        <RunBar state={runBarStates.pausedAtStart} />
      </div>
    </Specimen>
    <Specimen label='Run bar, failed'>
      <div className='p-4'>
        <RunBar state={runBarStates.failed} alert='The process of the construct ended with the exit code 1.' />
      </div>
    </Specimen>
    <Specimen label='Run bar, not done'>
      <div className='p-4'>
        <RunBar
          state={runBarStates.pausedAtStart}
          alert='Step back was not done. The construct has no tick to step back.'
        />
      </div>
    </Specimen>
    <Specimen label='Run bar, script fault'>
      <div className='p-4'>
        <RunBar state={runBarStates.pausedWithFault} alert={FAULT_LINE} />
      </div>
    </Specimen>
    <Specimen label='Run bar, reference fault'>
      <div className='p-4'>
        <RunBar state={runBarStates.pausedWithFault} alert={REFERENCE_FAULT_LINE} />
      </div>
    </Specimen>
    <Specimen label='Run controls, failed reload'>
      <div className='p-4'>
        <RunBar state={runBarStates.running} alert={FAILED_RELOAD_LINE} scriptsVersion={2} />
      </div>
    </Specimen>
    <Specimen label='Run controls, fault after a reload'>
      <div className='p-4'>
        <RunBar state={runBarStates.pausedWithFault} alert={FAULT_RELOADED_LINE} scriptsVersion={2} />
      </div>
    </Specimen>
    <Specimen label='Run bar, no link'>
      <div className='p-4'>
        <RunBar state={runBarStates.noLink} />
      </div>
    </Specimen>
    <Specimen label='Stage, stopped'>
      <div className='w-[672px] p-4'>
        <StageFrame message='Stopped. Press Run to start the product.' />
      </div>
    </Specimen>
    <Specimen label='Stage, connecting'>
      <div className='w-[672px] p-4'>
        <StageFrame message='Connecting to the product.' />
      </div>
    </Specimen>
    <Specimen label='Stage, no views'>
      <div className='w-[672px] p-4'>
        <StageFrame message={NO_VIEWS_MESSAGE} action={<Button variant='maker'>{goToViewName('Player')}</Button>} />
      </div>
    </Specimen>
    <Specimen label='Stage, no component type'>
      <div className='w-[672px] p-4'>
        <StageFrame message={NO_TYPE_MESSAGE} action={<Button variant='maker'>{GO_TO_NEW_TYPE}</Button>} />
      </div>
    </Specimen>
    <Specimen label='Stage, not reachable'>
      <div className='w-[672px] p-4'>
        <StageFrame notes={['The product is not reachable. The page tries again.']}>
          <div style={ACCENT_BOX} />
        </StageFrame>
      </div>
    </Specimen>
    <Specimen label='Stage, a picture'>
      <div className='w-[672px] p-4'>
        <StageFrame>
          <div style={ACCENT_BOX} />
          <p style={COUNT_LINE}>Count 7</p>
        </StageFrame>
      </div>
    </Specimen>
    <Specimen label='Stage, refused input'>
      <div className='w-[672px] p-4'>
        <StageFrame>
          <div style={ACCENT_BOX} />
          <p style={COUNT_LINE}>Count 7</p>
        </StageFrame>
        <StageRefusal shown />
      </div>
    </Specimen>
    <Specimen label='Stage, a picture scaled to fit'>
      <div className='flex h-[300px] w-[672px] flex-col p-4'>
        <StageFrame>
          <div style={{ ...ACCENT_BOX, height: 320, width: 900 }} />
          <p style={COUNT_LINE}>Count 7</p>
        </StageFrame>
      </div>
    </Specimen>
    <Specimen label='Stage, positioned elements'>
      <div className='flex h-[300px] w-[672px] flex-col p-4'>
        <StageFrame>
          <div style={{ ...ACCENT_BOX, position: 'fixed', top: 0, left: 0, height: 40, width: 40 }} />
          <div
            style={{ ...ACCENT_BOX, position: 'absolute', top: 120, left: 200, zIndex: 9999, height: 60, width: 120 }}
          />
          <p style={{ ...COUNT_LINE, position: 'absolute', top: 120, left: 340 }}>At 340, 120</p>
        </StageFrame>
      </div>
    </Specimen>
    <Specimen label='Stage, the outline of a selected entity'>
      <div className='flex h-[300px] w-[672px] flex-col p-4'>
        <StageFrame outline='e_player'>
          <div style={{ display: 'flex', gap: 24, padding: 8 }}>
            <div data-wishem-entity='e_player' style={VIEW}>
              <div style={MARKED} />
            </div>
            <div data-wishem-entity='e_coin' style={VIEW}>
              <div style={OTHER} />
            </div>
            <div data-wishem-entity='e_player' style={VIEW}>
              <div style={MARKED} />
            </div>
          </div>
        </StageFrame>
      </div>
    </Specimen>
    <Specimen label='Stage, the outline in a scaled picture'>
      <div className='flex h-[300px] w-[672px] flex-col p-4'>
        <StageFrame outline='e_player'>
          <div style={{ display: 'flex', gap: 120, padding: 8, width: 900 }}>
            <div data-wishem-entity='e_player' style={VIEW}>
              <div style={{ ...MARKED, height: 320 }} />
            </div>
            <div data-wishem-entity='e_coin' style={VIEW}>
              <div style={{ ...OTHER, height: 320 }} />
            </div>
            <div data-wishem-entity='e_player' style={VIEW}>
              <div style={{ ...MARKED, height: 320 }} />
            </div>
          </div>
        </StageFrame>
      </div>
    </Specimen>
    <Specimen label='Stage, a picture larger than the stage'>
      <div className='flex h-[300px] w-[672px] flex-col p-4'>
        <StageFrame>
          <div style={{ ...ACCENT_BOX, height: 600, width: 1400 }} />
        </StageFrame>
      </div>
    </Specimen>
    <Specimen label='Stage, taking keys'>
      <div className='w-[672px] p-4'>
        <Forced state='focus' testId='stage-keys-focus'>
          <StageFrame takesKeys>
            <div style={ACCENT_BOX} />
            <p style={COUNT_LINE}>Count 7</p>
          </StageFrame>
        </Forced>
      </div>
    </Specimen>
    <Specimen label='Stage, an input map that is not correct'>
      <div className='w-[672px] p-4'>
        <StageFrame notes={['The input map Runner is not correct: The key "Tab" is not a valid key name.']}>
          <div style={ACCENT_BOX} />
          <p style={COUNT_LINE}>Count 7</p>
        </StageFrame>
      </div>
    </Specimen>
    <Specimen label='Stage, the game has the keys'>
      <div className='w-[672px] p-4'>
        <Forced state='focus-within' testId='stage-game-keys'>
          <StageFrame>
            <div className='h-[180px] w-[320px] bg-accent' />
            <Button>Move</Button>
          </StageFrame>
        </Forced>
      </div>
    </Specimen>
    <Specimen label='Stage, no part of the game takes the keys'>
      <div className='w-[672px] p-4'>
        <Forced state='focus' testId='stage-no-keys'>
          <StageFrame notes={[KEYLESS_NOTE]}>
            <div className='h-[180px] w-[320px] bg-accent' />
            <p className='text-fg'>Count 7</p>
          </StageFrame>
        </Forced>
      </div>
    </Specimen>
  </>
)
