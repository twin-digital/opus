import { useState } from 'react'
import { Badge, TextInput, Tabs, type TabItem } from '@thrashplay/wishem-ui'
import { Forced } from '../../Forced.js'
import { Specimen } from '../../Specimen.js'

const items: TabItem[] = [
  { id: 'wish', label: 'Wish' },
  { id: 'code', label: 'Code' },
]

const withDisabled: TabItem[] = [
  { id: 'wish', label: 'Wish' },
  { id: 'code', label: 'Code', disabled: true },
  { id: 'notes', label: 'Notes' },
]

const withCounts: TabItem[] = [
  { id: 'wish', label: 'Wishes' },
  {
    id: 'problems',
    label: 'Problems',
    after: (
      <>
        <Badge variant='danger'>2 errors</Badge>
        <Badge variant='warning'>1 warning</Badge>
      </>
    ),
  },
]

const PANELS: Record<string, string> = {
  wish: 'The stored wish of the component type.',
  code: 'The code of the script.',
  notes: 'The notes of the component type.',
  problems: 'The problems of the product.',
}

interface TabsExampleProps {
  list?: readonly TabItem[]
  start: string
}

/**
 * Tabs that keep their own selection, so the keyboard works in the specimen.
 */
const TabsExample = ({ list = items, start }: TabsExampleProps) => {
  const [selected, setSelected] = useState(start)
  return (
    <Tabs label='Details' items={list} selected={selected} onSelect={setSelected}>
      <p className='text-ui text-fg'>{PANELS[selected]}</p>
    </Tabs>
  )
}

/**
 * Tabs with one panel for each item. The first panel holds a text field that keeps its text.
 */
const KeptPanelsExample = () => {
  const [selected, setSelected] = useState('wish')
  return (
    <Tabs
      label='Details'
      items={withCounts}
      selected={selected}
      onSelect={setSelected}
      panels={{
        wish: <TextInput aria-label='Wish text' />,
        problems: <p className='text-ui text-fg'>{PANELS.problems}</p>,
      }}
    />
  )
}

/**
 * The tabs in seven cases: the first tab selected, the second selected, hover, focus, a disabled tab, a narrow box, and content after a label.
 */
export const TabsSpecimens = () => (
  <div className='grid gap-4 min-[900px]:grid-cols-2'>
    <Specimen label='Tabs'>
      <div className='bg-surface p-4' data-testid='tabs-default'>
        <TabsExample start='wish' />
      </div>
    </Specimen>
    <Specimen label='Tabs, second selected'>
      <div className='bg-surface p-4' data-testid='tabs-second'>
        <TabsExample start='code' />
      </div>
    </Specimen>
    <Specimen label='Tabs, hover'>
      <Forced state='hover' testId='tabs-hover'>
        <div className='bg-surface p-4'>
          <TabsExample start='wish' />
        </div>
      </Forced>
    </Specimen>
    <Specimen label='Tabs, focus'>
      <Forced state='focus' testId='tabs-focus'>
        <div className='bg-surface p-4'>
          <TabsExample start='wish' />
        </div>
      </Forced>
    </Specimen>
    <Specimen label='Tabs, disabled tab'>
      <div className='bg-surface p-4' data-testid='tabs-disabled'>
        <TabsExample list={withDisabled} start='wish' />
      </div>
    </Specimen>
    <Specimen label='Tabs, narrow'>
      <div className='w-[320px] bg-surface p-4' data-testid='tabs-narrow'>
        <TabsExample start='wish' />
      </div>
    </Specimen>
    <Specimen label='Tabs, content after a label'>
      <div className='bg-surface p-4' data-testid='tabs-after'>
        <KeptPanelsExample />
      </div>
    </Specimen>
  </div>
)
