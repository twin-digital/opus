import { useState } from 'react'
import { Tabs, type TabItem } from '../../../components/Tabs.js'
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

const PANELS: Record<string, string> = {
  wish: 'The stored wish of the component type.',
  code: 'The code of the script.',
  notes: 'The notes of the component type.',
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
 * The tabs in six cases: the first tab selected, the second selected, hover, focus, a disabled tab, and a narrow box.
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
  </div>
)
