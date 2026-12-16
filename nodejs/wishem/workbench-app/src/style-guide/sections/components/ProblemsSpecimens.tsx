import type { Model, ProductProblem } from '@thrashplay/wishem-core'
import type { TasksPart, UpdatePart } from '@thrashplay/wishem-update'
import { useState } from 'react'
import { Dock } from '../../../components/Dock.js'
import { countProblems } from '../../../components/problem-order.js'
import { problemKey, type PlaceResult } from '../../../components/problem-place.js'
import { START_VIEW, type ProblemScope, type ProblemView } from '../../../components/problem-view.js'
import { ProblemCounts } from '../../../components/ProblemCounts.js'
import { ProblemsPanel } from '../../../components/ProblemsPanel.js'
import { runProblemRows, withRunFailure } from '../../../tools/run-problems.js'
import { Specimen } from '../../Specimen.js'

const noop = () => undefined

const eachSeverity: ProductProblem[] = [
  {
    severity: 'error',
    source: 'model',
    message: 'The text is not valid JSON.',
    file: 'state.json',
    line: 14,
    column: 5,
  },
  {
    severity: 'error',
    source: 'model',
    message: 'The value of the field is not a number.',
    file: 'state.json',
    line: 22,
    column: 18,
    thing: { kind: 'entity', entity: 'e_1a2b3c4d', label: 'Entity e_1a2b3c4d · Health · Max' },
  },
  {
    severity: 'warning',
    source: 'script',
    message: 'The script has no stored wish.',
    file: 'scripts/Count.ts',
    line: 3,
  },
  { severity: 'message', source: 'model', message: 'The last correct model stays.' },
]

const longMessage: ProductProblem[] = [
  {
    severity: 'error',
    source: 'script',
    message:
      'The script does not compile, and the text of this message is long enough to wrap in its cell on more than one line, with a path that has no break: scripts/ExtremelyLongNameOfAScriptThatHasNoBreakInItsName.ts',
    file: 'scripts/ExtremelyLongNameOfAScriptThatHasNoBreakInItsName.ts',
    line: 1024,
    column: 512,
    thing: { kind: 'script', script: 'Count', label: 'Script Count' },
  },
]

const bare: ProductProblem[] = [
  { severity: 'error', source: 'run', message: 'The run stopped because of a fault.' },
  { severity: 'warning', source: 'task', message: 'The task waits for a key.', file: 'tasks/Fetch.ts' },
  { severity: 'message', source: 'model', message: 'The last correct model stays.' },
]

const views: ProductProblem[] = [
  {
    severity: 'warning',
    source: 'view',
    message: 'The file is a symbolic link. The workbench does not follow it.',
    file: 'Leak.tsx',
  },
  {
    severity: 'error',
    source: 'view',
    message: 'Unterminated regular expression',
    file: 'Count.tsx',
    line: 3,
    column: 18,
  },
  {
    severity: 'error',
    source: 'view',
    message: "Cannot read properties of undefined (reading 'value')",
    file: 'Count.tsx',
    thing: { kind: 'view', view: 'Count.tsx', componentType: 'ct_6af38bd9', label: 'View Count · Counter' },
  },
]

const runProduct: Model = {
  definitions: [
    { id: 'ct_bomb', label: 'Bomb', fields: [] },
    { id: 'ct_job', label: 'Job', fields: [] },
    { id: 'ct_wait', label: 'Wait', fields: [] },
  ],
  entities: [
    {
      id: 'e_1a2b3c4d',
      enabled: true,
      components: [{ id: 'c_1a2b3c4d', type: 'ct_bomb', enabled: true, fields: {} }],
    },
    {
      id: 'e_2b3c4d5e',
      enabled: true,
      components: [{ id: 'c_2b3c4d5e', type: 'ct_job', enabled: true, fields: {} }],
    },
  ],
  assets: [],
}

const runUpdate = {
  fault: {
    script: 'Bomb',
    event: 'boom',
    entity: 'e_1a2b3c4d',
    component: 'c_1a2b3c4d',
    message: 'boom',
    line: 4,
    seq: 7,
  },
  waiting: [{ script: 'Wait', componentType: 'ct_wait', missing: [{ prop: 'target', field: 'fld_5e6f7a8b' }] }],
} as unknown as UpdatePart

const runTasks = {
  c_2b3c4d5e: { status: 'failed', entity: 'e_2b3c4d5e', script: 'Job', error: 'The task failed on purpose.' },
} as unknown as TasksPart

const runRows = withRunFailure(
  runProblemRows({ update: runUpdate, tasks: runTasks, product: runProduct }),
  'The run stopped: the construct of the product ended with an error.',
)

const many: ProductProblem[] = Array.from({ length: 130 }, (_, index) => ({
  severity: index % 10 === 0 ? 'warning' : 'error',
  source: 'model',
  message: `Problem ${String(index + 1).padStart(3, '0')} of the model.`,
  file: 'state.json',
  line: index + 1,
  column: 1,
}))

const withPlace: ProductProblem = {
  severity: 'error',
  source: 'run',
  message: 'Count failed in tick: boom',
  file: 'Count.ts',
  line: 3,
  thing: { kind: 'script', script: 'Count', label: 'Entity e_1a2b3c4d · Counter' },
}
const withNoPlace: ProductProblem = {
  severity: 'error',
  source: 'model',
  message: 'The text is not valid JSON.',
  file: 'state.json',
  line: 3,
  column: 12,
}
const goneThing: ProductProblem = {
  severity: 'error',
  source: 'model',
  message: 'The value of the field is not a number.',
  thing: { kind: 'entity', entity: 'e_1a2b3c4d', label: 'Entity e_1a2b3c4d' },
}

const filterRows: ProductProblem[] = [
  {
    severity: 'error',
    source: 'run',
    message: 'Count failed in tick: no coin left',
    file: 'Count.ts',
    line: 3,
    thing: { kind: 'entity', entity: 'e_99969ed3', label: 'Entity e_99969ed3 · Counter' },
  },
  {
    severity: 'error',
    source: 'model',
    message: 'The text is not valid JSON.',
    file: 'state.json',
    line: 3,
    column: 12,
  },
  {
    severity: 'warning',
    source: 'script',
    message: 'The script has no stored wish.',
    file: 'scripts/Count.ts',
    line: 3,
  },
  { severity: 'warning', source: 'task', message: 'The task waits for a key.', file: 'tasks/Fetch.ts' },
  { severity: 'warning', source: 'model', message: 'The coin field has no value.', file: 'state.json', line: 9 },
  { severity: 'message', source: 'model', message: 'The last correct model stays.' },
]

/**
 * The panel with a view in state, so that the filter bar works in the style guide.
 */
const FilterPanel = ({ start, scope }: { start: ProblemView; scope?: ProblemScope }) => {
  const [view, setView] = useState(start)
  return <ProblemsPanel problems={filterRows} view={view} onView={setView} scope={scope} />
}

const placeOf = (problem: ProductProblem): PlaceResult => {
  if (problem === withPlace) {
    return {
      found: true,
      place: { kind: 'code', componentType: 'ct_6af38bd9', file: 'scripts/Count.ts', line: 3 },
      label: 'Entity e_1a2b3c4d · Counter',
    }
  }
  return problem === goneThing ?
      { found: false, text: 'Entity e_1a2b3c4d is not on the page now.' }
    : { found: false, text: 'This problem has no place on the page.' }
}

const dockOf = (problems: readonly ProductProblem[], folded = false) => (
  <Dock
    selected='problems'
    onSelect={noop}
    folded={folded}
    onFold={noop}
    tabs={[
      { id: 'wishes', label: 'Wishes', panel: <p className='text-ui text-fg-muted'>No wishes yet.</p> },
      {
        id: 'problems',
        label: 'Problems',
        after: <ProblemCounts {...countProblems(problems)} />,
        panel: <ProblemsPanel problems={problems} />,
      },
    ]}
  />
)

/**
 * The problems panel in fifteen states, and the dock with the tab `Problems` selected: wide, narrow, and folded.
 */
export const ProblemsSpecimens = () => (
  <div className='grid items-start gap-4'>
    <Specimen label='Problems, none'>
      <div className='bg-surface p-4'>
        <ProblemsPanel problems={[]} />
      </div>
    </Specimen>
    <Specimen label='Problems, each severity'>
      <div className='bg-surface p-4'>
        <ProblemsPanel problems={eachSeverity} />
      </div>
    </Specimen>
    <Specimen label='Problems, long message'>
      <div className='bg-surface p-4'>
        <ProblemsPanel problems={longMessage} />
      </div>
    </Specimen>
    <Specimen label='Problems, no line and no thing'>
      <div className='bg-surface p-4'>
        <ProblemsPanel problems={bare} />
      </div>
    </Specimen>
    <Specimen label='Problems, views'>
      <div className='bg-surface p-4'>
        <ProblemsPanel problems={views} />
      </div>
    </Specimen>
    <Specimen label='Problems, rows of the run'>
      <div className='bg-surface p-4'>
        <ProblemsPanel problems={runRows} />
      </div>
    </Specimen>
    <Specimen label='Problems, more than the limit'>
      <div className='bg-surface p-4'>
        <ProblemsPanel problems={many} />
      </div>
    </Specimen>
    <Specimen label='Problems, selected row with a place'>
      <div className='bg-surface p-4'>
        <ProblemsPanel problems={[withPlace, withNoPlace]} onGoTo={placeOf} initialSelected={problemKey(withPlace)} />
      </div>
    </Specimen>
    <Specimen label='Problems, selected row with no place'>
      <div className='bg-surface p-4'>
        <ProblemsPanel problems={[withPlace, withNoPlace]} onGoTo={placeOf} initialSelected={problemKey(withNoPlace)} />
      </div>
    </Specimen>
    <Specimen label='Problems, thing not on the page'>
      <div className='bg-surface p-4'>
        <ProblemsPanel problems={[goneThing, withNoPlace]} onGoTo={placeOf} initialSelected={problemKey(goneThing)} />
      </div>
    </Specimen>
    <Specimen label='Problems, filters at the start'>
      <div className='bg-surface p-4'>
        <FilterPanel start={START_VIEW} />
      </div>
    </Specimen>
    <Specimen label='Problems, a filter on'>
      <div className='bg-surface p-4'>
        <FilterPanel
          start={{ ...START_VIEW, severities: { ...START_VIEW.severities, warning: false }, text: 'coin' }}
        />
      </div>
    </Specimen>
    <Specimen label='Problems, no matching row'>
      <div className='bg-surface p-4'>
        <FilterPanel start={{ ...START_VIEW, text: 'zzz' }} />
      </div>
    </Specimen>
    <Specimen label='Problems, no selected entity'>
      <div className='bg-surface p-4'>
        <FilterPanel start={{ ...START_VIEW, entityOnly: true }} />
      </div>
    </Specimen>
    <Specimen label='Problems, sorted by file'>
      <div className='bg-surface p-4'>
        <FilterPanel start={{ ...START_VIEW, sort: { column: 'file', direction: 'ascending' } }} />
      </div>
    </Specimen>
    <Specimen label='Dock, problems tab'>{dockOf(eachSeverity)}</Specimen>
    <Specimen label='Dock, folded with problems'>{dockOf(eachSeverity, true)}</Specimen>
    <Specimen label='Dock, narrow'>
      <div className='w-[320px]' data-testid='dock-narrow'>
        {dockOf(eachSeverity)}
      </div>
    </Specimen>
  </div>
)
