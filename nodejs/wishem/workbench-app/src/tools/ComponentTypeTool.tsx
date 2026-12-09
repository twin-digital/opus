import { agentInputs, lastTurns, type AgentPart, type WishEntry } from '@thrashplay/wishem-agent/wishes'
import type { CodePart, Id, Model } from '@thrashplay/wishem-core'
import { sendInput, type InputPort } from '@thrashplay/wishem-renderer-react'
import type { UpdatePart } from '@thrashplay/wishem-update'
import { useLayoutEffect, useRef, useState } from 'react'
import { ComponentTypePanel } from '../components/ComponentTypePanel.js'
import { newId } from '../components/new-id.js'
import type { ChangeOutcome } from '../components/FieldRow.js'
import type { NewField } from '../components/FieldForm.js'
import { fieldUse, typeUse } from '../components/remove-count.js'
import { scriptStatus } from '../components/script-status.js'
import { outcomeText } from '../outcome-text.js'
import type { PagePort } from './page-port.js'
import { faultText, useScriptFault } from './script-fault.js'
import { usePart } from './use-part.js'
import { useSecrets } from './use-secrets.js'
import type { StageState } from './use-stage-link.js'

export interface ComponentTypeToolProps {
  port: PagePort
  /**
   * With no value, the prompt box is disabled.
   */
  input: InputPort | undefined
  /**
   * The stage link of `play`. The fault of the product comes from it.
   */
  stage: StageState
  target: 'product' | 'workbench'
  type: Id
  /**
   * Each selected entity, as `<source>:<id>`.
   */
  selection: readonly string[]
  onBack: () => void
  /**
   * Called after the store accepts `remove-component-type`.
   */
  onRemoved?: () => void
}

const NO_PART: AgentPart = { wishes: [], used: [] }
const NO_CODE: CodePart = {}
const NO_COUNT = { entities: 0, assets: 0 }

const isRunning = (entry: WishEntry): boolean => entry.status === 'running' || entry.status === 'stopping'

/**
 * The tool of the component type panel. It reads the parts of its target, sends the wishes and the stops, and keeps
 * the state of the page only: the tab, the send in flight, the refusal line, and the prompt box.
 */
export const ComponentTypeTool = ({
  port,
  input,
  stage,
  target,
  type,
  selection,
  onBack,
  onRemoved,
}: ComponentTypeToolProps) => {
  const model = usePart(port, target === 'product' ? 'product' : 'store') as Model | undefined
  const code = (usePart(port, target === 'product' ? 'product-code' : 'code') as CodePart | undefined) ?? NO_CODE
  const part = (usePart(port, 'agent') as AgentPart | undefined) ?? NO_PART
  const secrets = useSecrets()
  const stageFault = useScriptFault(stage)
  const updatePart = usePart(port, 'update') as UpdatePart | undefined
  const fault = target === 'product' ? stageFault : (updatePart?.fault ?? undefined)
  const [tab, setTab] = useState<'wish' | 'code'>('wish')
  const [sending, setSending] = useState<string>()
  const [sendLine, setSendLine] = useState<string>()
  const [ownWish, setOwnWish] = useState<string>()
  const [sentText, setSentText] = useState('')
  const [box, setBox] = useState<{ key: number; draft: string } | undefined>()
  const [seen, setSeen] = useState<{ working: boolean; stored: string | undefined }>()
  const busy = useRef(false)
  const wrapper = useRef<HTMLDivElement>(null)

  const info = scriptStatus({ part: code, componentType: type, fault })
  const definition = model?.definitions.find((candidate) => candidate.id === type)
  const stored = info.stored?.text

  const here = (entry: WishEntry): boolean =>
    entry.place.kind === 'component-type' && entry.place.target === target && entry.place.componentType === type
  // After the panel opens again, a running wish of this panel is the own wish.
  const own =
    part.wishes.find((entry) => entry.wish === ownWish) ?? part.wishes.find((entry) => isRunning(entry) && here(entry))
  const sentInPart = sending !== undefined && part.wishes.some((entry) => entry.wish === sending)
  const inFlight = sending !== undefined && !sentInPart
  const working = inFlight || (own !== undefined && isRunning(own))
  const other = !working && part.wishes.some(isRunning)

  // The send ends when the part holds its entry.
  if (sentInPart) {
    setSending(undefined)
  }

  // The box shows the stored wish at the end of an own wish and at each change of the stored wish while idle.
  const current = box ?? { key: 0, draft: stored ?? '' }
  if (seen === undefined) {
    setSeen({ working, stored })
  } else if (seen.working !== working || seen.stored !== stored) {
    setSeen({ working, stored })
    if (!working && (seen.working || seen.stored !== stored)) {
      setBox({ key: current.key + 1, draft: stored ?? sentText })
    }
  }

  // The heading of the panel takes the focus when the panel opens.
  useLayoutEffect(() => {
    const root = wrapper.current
    ;(root?.querySelector<HTMLElement>('h2') ?? root?.querySelector<HTMLElement>('button'))?.focus()
  }, [])

  const send = async (text: string) => {
    if (busy.current) {
      return
    }
    busy.current = true
    const wish = `wish-${crypto.randomUUID()}`
    setSending(wish)
    setOwnWish(wish)
    setSentText(text)
    setSendLine(undefined)
    const outcome = await sendInput(
      input,
      agentInputs.wish({
        wish,
        text,
        place: { kind: 'component-type', target, componentType: type },
        selection: [...selection],
        turns: lastTurns(part),
      }),
    )
    busy.current = false
    if (!outcome.ok) {
      setSending(undefined)
      setSendLine(`Not sent. ${outcomeText(outcome, 'the wishes')}`)
      setBox({ key: current.key + 1, draft: text })
      setSeen((previous) => previous && { ...previous, working: false })
    }
  }

  const store = target === 'product' ? 'product' : 'store'
  const change = async (operation: string, payload: unknown, subject: string): Promise<ChangeOutcome> => {
    const outcome = await sendInput(input, { type: `${store}/${operation}`, payload })
    return outcome.ok ? { saved: true } : { saved: false, reason: outcomeText(outcome, subject) }
  }
  const edit =
    input === undefined ? undefined : (
      {
        onAddField: (field: NewField) =>
          change('add-field', { componentType: type, field: { id: newId('fld'), ...field } }, 'the field'),
        onRename: (label: string, field?: Id) =>
          change(
            'set-label',
            field === undefined ? { componentType: type, label } : { componentType: type, field, label },
            'the label',
          ),
        onRemoveField: (field: Id) => change('remove-field', { componentType: type, field }, 'the field'),
        onRemoveType: async () => {
          const outcome = await change('remove-component-type', { componentType: type }, 'the component type')
          if (outcome.saved) {
            onRemoved?.()
          }
          return outcome
        },
      }
    )

  const stop = () => {
    if (own !== undefined) {
      void sendInput(input, agentInputs.stop(own.wish))
    }
  }

  const disabledReason =
    input === undefined ? 'Not connected'
    : other ? 'A wish runs.'
    : undefined

  return (
    <div ref={wrapper}>
      <ComponentTypePanel
        label={definition?.label ?? type}
        target={target}
        fields={(definition?.fields ?? []).map((field) => ({
          id: field.id,
          label: field.label,
          type: field.type,
          count: model === undefined ? NO_COUNT : fieldUse(model, type, field.id),
        }))}
        typeLabels={(model?.definitions ?? []).filter((other) => other.id !== type).map((other) => other.label)}
        types={(model?.definitions ?? []).map((other) => ({ id: other.id, label: other.label }))}
        typeCount={model === undefined ? NO_COUNT : typeUse(model, type)}
        {...(edit !== undefined && { edit })}
        info={info}
        {...(info.status === 'error' && fault !== undefined && { faultText: faultText(fault) })}
        entityCount={
          model?.entities.filter((entity) => entity.components.some((component) => component.type === type)).length ?? 0
        }
        secrets={info.secrets}
        storedSecrets={{
          status: secrets.status,
          names: secrets.names,
          ...(secrets.error !== undefined && { error: secrets.error }),
        }}
        onSaveKey={secrets.save}
        tab={tab}
        onTab={setTab}
        box={current}
        working={working}
        {...(disabledReason !== undefined && { disabledReason })}
        {...(sendLine !== undefined && { sendLine })}
        gone={definition === undefined}
        onSend={(text) => {
          void send(text)
        }}
        onStop={stop}
        onBack={onBack}
      />
    </div>
  )
}
