import { useState } from 'react'
import { Badge, TextInput, Tabs, ThemeScope, type TabItem } from '@thrashplay/wishem-ui'
import { Drive } from '../../Drive.js'
import { Forced } from '../../Forced.js'
import { useSectionTheme } from '../../Section.js'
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

const manyItems: TabItem[] = [
  { id: 'game', label: 'Game' },
  ...['One', 'Two', 'Three', 'Four', 'Five', 'Six'].map((label) => ({ id: label.toLowerCase(), label })),
  { id: 'settings', label: 'Settings', keep: true },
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
 * Tabs with more tabs than fit, so that some of them are in the menu `More`.
 */
const MoreExample = ({ start = 'game' }: { start?: string }) => {
  const [selected, setSelected] = useState(start)
  return (
    <Tabs label='Details' more='More' items={manyItems} selected={selected} onSelect={setSelected}>
      <p className='text-ui text-fg'>Panel of {manyItems.find((item) => item.id === selected)?.label}</p>
    </Tabs>
  )
}

/**
 * Tabs that fill a box, with a panel that is higher than the box.
 */
const FillExample = () => {
  const [selected, setSelected] = useState('wish')
  return (
    <Tabs
      label='Details'
      items={items}
      selected={selected}
      onSelect={setSelected}
      fill
      panels={{
        wish: (
          <div className='h-[900px]'>
            <TextInput aria-label='Wish text' />
          </div>
        ),
        code: <p className='text-ui text-fg'>{PANELS.code}</p>,
      }}
    />
  )
}

/**
 * The tabs in eleven cases: the first tab selected, the second selected, hover, focus, a disabled tab, a narrow box,
 * content after a label, the fill mode, and the menu `More` closed, open, and with its choice selected.
 */
export const TabsSpecimens = () => {
  const theme = useSectionTheme() ?? 'light'

  // The specimens have their own scope, so the open menu is inside the screenshot element of the group.
  return (
    <ThemeScope theme={theme}>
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
        <Specimen label='Tabs, fill'>
          <div className='h-[320px] bg-surface p-4' data-testid='tabs-fill'>
            <FillExample />
          </div>
        </Specimen>
        <Specimen label='Tabs, more'>
          <div className='w-[360px] bg-surface p-4' data-testid='tabs-more'>
            <MoreExample />
          </div>
        </Specimen>
        <Specimen label='Tabs, more open'>
          <div className='h-[300px] w-[360px] bg-surface p-4' data-testid='tabs-more-open'>
            <Drive drive={async (steps) => steps.press('More')}>
              <MoreExample />
            </Drive>
          </div>
        </Specimen>
        <Specimen label='Tabs, more with the selected tab from the menu'>
          <div className='w-[360px] bg-surface p-4' data-testid='tabs-more-chosen'>
            <MoreExample start='six' />
          </div>
        </Specimen>
      </div>
    </ThemeScope>
  )
}
