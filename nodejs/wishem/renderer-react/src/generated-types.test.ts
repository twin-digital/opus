// The type check of the package reads the `@ts-expect-error` lines. The test body only runs a stub.
import { expect, it } from 'vitest'
import { stubViewTools, type ViewTools } from './view-tools.js'

interface ImageItem {
  readonly image: string
  readonly candidate?: string
  readonly notes: Readonly<Record<string, string | number | boolean>>
}

/**
 * The form of a generated file for a component type with a string, a boolean, a number, a bytes, an asset, and a component field.
 */
interface Values {
  readonly title: string
  readonly done: boolean
  readonly points: number
  readonly steps: readonly string[]
  readonly frames: readonly string[]
  readonly images: readonly ImageItem[]
  readonly bytes: string
  readonly image: string
  readonly target: string
}

interface Props extends Readonly<Partial<Values>> {
  readonly wishem: ViewTools<Values>
}

const takesText = (_text: string) => undefined
const takesNumber = (_number: number) => undefined

/**
 * Never called. The type check reads it.
 */
export const typeChecks = (props: Props) => {
  void props.wishem.setField('title', 'a')
  void props.wishem.setField('done', true)
  void props.wishem.setField('points', 3)

  void props.wishem.setField('steps', ['e_00000000-0000-4000-8000-000000000000'])

  void props.wishem.setField('frames', ['a_00000000-0000-4000-8000-000000000000'])

  void props.wishem.setField('images', [
    { image: 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', notes: {} },
  ])

  void props.wishem.setField('bytes', 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
  void props.wishem.setField('image', 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f')

  void props.wishem.setField('target', 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a')

  // @ts-expect-error The field `target` takes the ID of a component as text.
  void props.wishem.setField('target', 7)

  // @ts-expect-error A component prop is not a number.
  takesNumber(props.target)

  // @ts-expect-error The field `image` takes the ID of an asset as text.
  void props.wishem.setField('image', 7)

  // @ts-expect-error The field `bytes` takes a hash as text.
  void props.wishem.setField('bytes', true)

  // @ts-expect-error The field `steps` takes a list of IDs.
  void props.wishem.setField('steps', 'e_00000000-0000-4000-8000-000000000000')

  // @ts-expect-error The field `frames` takes a list of IDs.
  void props.wishem.setField('frames', 'a_00000000-0000-4000-8000-000000000000')

  // @ts-expect-error The field `images` takes a list of items.
  void props.wishem.setField('images', 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')

  // @ts-expect-error The field `done` takes a boolean.
  void props.wishem.setField('done', 'yes')

  // @ts-expect-error No field has the name `colour`.
  void props.wishem.setField('colour', 'red')

  // @ts-expect-error A number prop is not text.
  takesText(props.points)

  // @ts-expect-error An asset prop is not a number.
  takesNumber(props.image)

  // @ts-expect-error A view reads only the props that the type has.
  void props.colour
}

it('accepts a stub as the prop wishem of a generated type', async () => {
  const { tools, calls } = stubViewTools<Values>()
  await tools.setField('done', true)
  expect(calls).toEqual([{ kind: 'setField', name: 'done', value: true }])
})
