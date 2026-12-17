import type { InputOutcome, ViewTools } from '@thrashplay/wishem-renderer-react'
import { Button, Checkbox, Field, TextInput, Thumbnail } from '@thrashplay/wishem-ui'
import { useRef, useState } from 'react'
import { generatePrice } from './generate-price.ts'

interface Item {
  image: string
  notes: Record<string, string | number | boolean>
}

interface Values {
  prompt: string
  width: number
  height: number
  count: number
  transparent: boolean
}

interface Props {
  name: string | undefined
  prompt: string | undefined
  width: number | undefined
  height: number | undefined
  count: number | undefined
  transparent: boolean | undefined
  references: readonly Item[] | undefined
  output: readonly Item[] | undefined
  runs: readonly Item[] | undefined
  wishem: ViewTools<Values>
  /**
   * The first state of the refine, for the style guide.
   */
  initial?: { refine: readonly string[]; instructions: string }
}

const sectionLabel = 'font-mono text-label font-medium text-fg-muted uppercase'

const reasonOf = (lead: string, outcome: InputOutcome): string | undefined =>
  outcome.ok ? undefined : `${lead} ${outcome.problems[0]?.message ?? ''}`.trim()

const Problem = ({ text }: { text: string | undefined }) =>
  text === undefined ? null : (
    <p role='alert' className='basis-full text-small break-words text-danger-text'>
      {text}
    </p>
  )

const priceText = (usd: number | undefined, count: number): string =>
  usd === undefined ? 'The price is not known.' : (
    `About $${Math.max(usd, 0.01).toFixed(2)} for ${count} ${count === 1 ? 'picture' : 'pictures'}`
  )

/**
 * A text field that sets its value one time, at Enter or when the focus leaves it. A text that `read` refuses goes
 * back to the value.
 */
const Setting = <T extends string | number>({
  label,
  value,
  read,
  numeric = false,
  onSet,
}: {
  label: string
  value: T | undefined
  read: (text: string) => T | undefined
  numeric?: boolean
  onSet: (value: T) => Promise<InputOutcome>
}) => {
  const [draft, setDraft] = useState<string>()
  const [problem, setProblem] = useState<string>()
  const sent = useRef<string>(undefined)
  const shown = String(value ?? '')

  const commit = async () => {
    if (draft === undefined || draft === sent.current) {
      return
    }
    const next = read(draft)
    if (next === undefined || draft === shown) {
      setDraft(undefined)
      return
    }
    sent.current = draft
    const outcome = await onSet(next)
    setProblem(reasonOf('Not saved.', outcome))
    if (outcome.ok) {
      setDraft(undefined)
    }
  }

  return (
    <div className='grid min-w-0 gap-1'>
      <Field label={label}>
        <TextInput
          inputMode={numeric ? 'numeric' : undefined}
          value={draft ?? shown}
          onChange={(event) => {
            sent.current = undefined
            setDraft(event.currentTarget.value)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              void commit()
            }
          }}
          onBlur={() => void commit()}
        />
      </Field>
      <Problem text={problem} />
    </div>
  )
}

const textOf = (text: string): string => text
const numberOf = (text: string): number | undefined =>
  text.trim() !== '' && Number.isFinite(Number(text)) ? Number(text) : undefined

/**
 * The view of the stage type Generate: the settings, the price of a run, and the refine of pictures of `runs`.
 */
const GenerateView = ({
  name = '',
  prompt,
  width,
  height,
  count,
  transparent = true,
  references,
  output,
  runs = [],
  wishem,
  initial,
}: Props) => {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set(initial?.refine))
  const [instructions, setInstructions] = useState(initial?.instructions ?? '')
  const [problem, setProblem] = useState<string>()
  const working = wishem.task.status === 'working'
  const settings = { width, height, count, references }
  const pictures = runs.map(({ image, notes }) => ({
    image,
    label: `${name} ${String(notes.run)}.${String(notes.number)}`,
  }))
  const labels = pictures.map(({ label }) => label).filter((label) => selected.has(label))
  const total = count ?? 1

  const start = async (values: Record<string, string | boolean>) => {
    setProblem(undefined)
    setProblem(reasonOf('Not started.', await wishem.send('run', values)))
  }

  const toggle = (label: string) => {
    const next = new Set(selected)
    if (!next.delete(label)) {
      next.add(label)
    }
    setSelected(next)
  }

  const setNumber = (field: 'width' | 'height' | 'count') => (value: number) => wishem.setField(field, value)

  return (
    <div className='grid min-w-0 gap-3'>
      <Setting label='Prompt' value={prompt} read={textOf} onSet={(value) => wishem.setField('prompt', value)} />
      <div className='flex min-w-0 flex-wrap items-start gap-2'>
        <div className='w-20'>
          <Setting label='Width' value={width} read={numberOf} numeric onSet={setNumber('width')} />
        </div>
        <div className='w-20'>
          <Setting label='Height' value={height} read={numberOf} numeric onSet={setNumber('height')} />
        </div>
        <div className='w-40'>
          <Setting label='Number of pictures' value={count} read={numberOf} numeric onSet={setNumber('count')} />
        </div>
      </div>
      <div>
        <Checkbox
          aria-label='Transparent background'
          checked={transparent}
          onChange={(checked) => void wishem.setField('transparent', checked)}
        >
          Transparent background
        </Checkbox>
      </div>
      <div className='flex min-w-0 flex-wrap items-center gap-2'>
        <p role='status' className='text-small text-fg-muted'>
          {(prompt ?? '').trim() === '' ? 'Write a prompt.' : priceText(generatePrice(settings, false), total)}
        </p>
        {output !== undefined && output.length > 0 && (
          <Button disabled={working} onClick={() => void start({ add: true })}>
            Generate more
          </Button>
        )}
      </div>
      <span className={sectionLabel}>Refine</span>
      {pictures.length > 0 && (
        <ul className='flex min-w-0 flex-wrap gap-3'>
          {pictures.map(({ image, label }) => (
            <li key={label} className='flex items-center gap-1'>
              <Thumbnail hash={image} bytesUrl={(hash) => wishem.bytesUrl(hash) ?? ''} />
              <Checkbox
                aria-label={`Refine from ${label}`}
                checked={selected.has(label)}
                onChange={() => {
                  toggle(label)
                }}
              >
                {label}
              </Checkbox>
            </li>
          ))}
        </ul>
      )}
      <Field label='Instructions'>
        <TextInput
          value={instructions}
          onChange={(event) => {
            setInstructions(event.currentTarget.value)
          }}
        />
      </Field>
      <div className='flex min-w-0 flex-wrap items-center gap-2'>
        <p role='status' className='text-small text-fg-muted'>
          {priceText(generatePrice(settings, true), total)}
        </p>
        <Button
          disabled={working || labels.length === 0 || instructions.trim() === ''}
          onClick={() => void start({ refine: labels.join('\n'), instructions })}
        >
          Refine
        </Button>
      </div>
      <Problem text={problem} />
    </div>
  )
}

export default GenerateView
