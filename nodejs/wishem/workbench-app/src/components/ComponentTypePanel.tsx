import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Button } from './Button.js'
import { Badge } from './Badge.js'
import { Callout } from './Callout.js'
import { PromptBox } from './PromptBox.js'
import { ScriptStatusBadge } from './ScriptStatusBadge.js'
import type { ScriptInfo } from './script-status.js'
import { Tabs, type TabItem } from './Tabs.js'
import { ZeroState } from './ZeroState.js'

export interface ComponentTypePanelProps {
  label: string
  target: 'product' | 'workbench'
  fields: readonly { label: string; type: string }[]
  info: ScriptInfo
  /**
   * The text of the fault. The panel shows it when the status is `error`.
   */
  faultText?: string
  entityCount: number
  tab: 'wish' | 'code'
  onTab: (tab: 'wish' | 'code') => void
  /**
   * A new `key` remounts the prompt box with `draft`.
   */
  box: { key: number; draft: string }
  working: boolean
  /**
   * Disables the box, for example `Not connected` or `A wish runs.`.
   */
  disabledReason?: string
  /**
   * The whole line of a refused send, for example `Not sent. The hub is not connected.`.
   */
  sendLine?: string
  /**
   * The model of the target no longer has the type.
   */
  gone: boolean
  onSend: (text: string) => void
  onStop: () => void
  onBack: () => void
}

const TABS: readonly TabItem[] = [
  { id: 'wish', label: 'Wish' },
  { id: 'code', label: 'Code' },
]

const PLACEHOLDER = 'Describe what this component type does.'

const entityText = (count: number): string =>
  count === 0 ? 'No entity'
  : count === 1 ? '1 entity'
  : `${count} entities`

const sectionClass = 'grid gap-3 bg-surface p-4'

interface RowProps {
  name: string
  children: ReactNode
}

const Row = ({ name, children }: RowProps) => (
  <div className='grid grid-cols-1 gap-x-3 gap-y-0.5 @min-[30rem]:grid-cols-[6rem_minmax(0,1fr)]'>
    <dt className='font-mono text-label text-fg-muted uppercase'>{name}</dt>
    <dd className='text-ui break-words text-fg'>{children}</dd>
  </div>
)

const List = ({ items }: { items: readonly string[] }) => (
  <ul className='grid gap-0.5'>
    {items.map((item, index) => (
      <li key={index} className='font-mono'>
        {item}
      </li>
    ))}
  </ul>
)

const BackButton = ({ onBack }: { onBack: () => void }) => (
  <div>
    <Button variant='quiet' onClick={onBack}>
      <span aria-hidden='true' className='mr-1'>
        ‹
      </span>
      Back to the product panel
    </Button>
  </div>
)

/**
 * The panel of a component type: its fields, script, views, and entities, and the tabs for its stored wish and its
 * code. Every text shows as plain text.
 */
export const ComponentTypePanel = ({
  label,
  target,
  fields,
  info,
  faultText,
  entityCount,
  tab,
  onTab,
  box,
  working,
  disabledReason,
  sendLine,
  gone,
  onSend,
  onStop,
  onBack,
}: ComponentTypePanelProps) => {
  const boxRef = useRef<HTMLDivElement>(null)
  const boxHadFocus = useRef(false)
  const previousKey = useRef(box.key)

  // The text keeps the focus through a remount of the box.
  useLayoutEffect(() => {
    if (previousKey.current === box.key) {
      return
    }
    previousKey.current = box.key
    if (boxHadFocus.current) {
      boxRef.current?.querySelector('textarea')?.focus()
    }
  }, [box.key])

  if (gone) {
    return (
      <section aria-label={`Component type ${label}`} className={sectionClass}>
        <BackButton onBack={onBack} />
        <ZeroState label='Component type' message={`This component type is not in the ${target}.`} />
      </section>
    )
  }

  return (
    <section aria-label={`Component type ${label}`} className={sectionClass}>
      <BackButton onBack={onBack} />
      <div className='flex flex-wrap items-center justify-between gap-x-3 gap-y-1'>
        <h2 tabIndex={-1} className='min-w-0 text-ui font-semibold break-words text-fg'>
          {label}
        </h2>
        <Badge>Component type</Badge>
      </div>
      <dl className='@container grid gap-2'>
        <Row name='Fields'>
          {fields.length === 0 ? 'No fields' : <List items={fields.map((field) => `${field.label} · ${field.type}`)} />}
        </Row>
        <Row name='Script'>
          <span className='flex flex-wrap items-center gap-x-2 gap-y-1'>
            {info.codePath !== undefined && <span className='font-mono'>{info.codePath}</span>}
            <ScriptStatusBadge status={info.status} />
          </span>
        </Row>
        <Row name='Views'>
          {info.views.length === 0 ?
            'No views'
          : <List items={info.views.map((entry) => `${entry.name} · ${entry.kind}`)} />}
        </Row>
        <Row name='Used by'>{entityText(entityCount)}</Row>
      </dl>
      {info.status === 'error' && (
        <Callout variant='danger' title='Script error'>
          {faultText}
        </Callout>
      )}
      <Tabs
        label='Component type views'
        items={TABS}
        selected={tab}
        onSelect={(id) => {
          onTab(id as 'wish' | 'code')
        }}
      >
        {tab === 'wish' ?
          <div
            ref={boxRef}
            className='grid gap-2'
            onFocus={() => {
              boxHadFocus.current = true
            }}
            onBlur={(event) => {
              // A removed element gives no real blur.
              if (event.target.isConnected) {
                boxHadFocus.current = false
              }
            }}
          >
            <PromptBox
              key={box.key}
              label='Stored wish'
              placeholder={PLACEHOLDER}
              minLines={2}
              maxLines={8}
              defaultValue={box.draft}
              working={working}
              disabled={disabledReason !== undefined}
              disabledReason={disabledReason}
              onSend={onSend}
              onStop={onStop}
            />
            {info.stored?.by === 'agent' && <p className='text-small text-fg-muted'>The agent wrote this wish.</p>}
            {info.storedProblem !== undefined && (
              <p className='text-small break-words text-danger-text'>{info.storedProblem}</p>
            )}
            {sendLine !== undefined && <p className='text-small break-words text-danger-text'>{sendLine}</p>}
          </div>
        : info.codePath === undefined ?
          <ZeroState label='Code' message='This type has no script. Make a wish in the tab Wish to make one.' />
        : <div className='grid gap-2'>
            <p className='font-mono text-small break-words text-fg-muted'>{info.codePath}</p>
            <pre
              tabIndex={0}
              aria-label={`Code of ${info.codePath}`}
              className='max-h-80 overflow-auto rounded-md border border-line bg-ground p-3 font-mono text-small whitespace-pre text-fg'
            >
              {info.code ?? ''}
            </pre>
          </div>
        }
      </Tabs>
    </section>
  )
}
