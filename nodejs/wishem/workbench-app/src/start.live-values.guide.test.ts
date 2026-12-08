// @vitest-environment node
// Step 9 of the test guide of the change 917 (a product change keeps the live values): the workbench with the scripted
// agent, real files, and real processes. `play` is paused with a count that differs from the authored value.
// Local times (Node.js 24 and 26): the start takes below 3 seconds and each other wait takes below 1 second.
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { agentInputs, newWishId, type AgentPart, type WishEntry } from '@thrashplay/wishem-agent'
import { createScriptedAdapter, type AgentScript } from '@thrashplay/wishem-agent/adapters/scripted'
import { isEqual, type Model } from '@thrashplay/wishem-core'
import {
  countOf,
  drive,
  makeGuideFolders,
  removeGuideFolders,
  startGuide,
  untilNoProcess,
  type Client,
  type Guide,
  type GuideFolders,
} from './test/code-guide.js'

/**
 * The limit of each wait. The expected time is below 1 second.
 */
const WAIT_MS = 15_000
const TEST_MS = 120_000
const COLOR_COMPONENT = 'c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94'
const COLOR_FIELD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
const FIRST_COLOR = '#1d4ed8'

const script = JSON.parse(
  readFileSync(join(import.meta.dirname, '..', 'tests', 'fixtures', 'agent', 'live-values.json'), 'utf8'),
) as AgentScript

const modelOf = (client: Client) => client.output.read().product as Model
const componentsOf = (model: Model) => model.entities.flatMap((entity) => entity.components)
const idsAndTypes = (model: Model) => componentsOf(model).map(({ id, type }) => ({ id, type }))
const storeOf = (client: Client) => client.output.read().store as Model
const colorOf = (model: Model, id: string) =>
  componentsOf(model).find((component) => component.id === id)?.fields[COLOR_FIELD]
const agentOf = (client: Client) => client.output.read().agent as AgentPart

describe('step 9: a wish and an undo keep the live values of play', () => {
  let folders: GuideFolders
  let guide: Guide | undefined

  beforeEach(() => {
    folders = makeGuideFolders()
  })

  afterEach(async () => {
    try {
      await guide?.close()
    } finally {
      guide = undefined
      const left = await untilNoProcess(folders.root)
      removeGuideFolders(folders)
      expect(left).toEqual([])
    }
  })

  it(
    'the count of play stays through the wish with four changes and through the undo',
    { timeout: TEST_MS },
    async () => {
      const started = await startGuide(folders, { agent: createScriptedAdapter(script) })
      guide = started
      const driven = await drive(started)
      const { workbench } = driven
      const entryOf = (wish: string): WishEntry | undefined =>
        agentOf(workbench).wishes.find((entry) => entry.wish === wish)

      // Three steps make the count differ from the authored value.
      for (let step = 0; step < 3; step++) {
        expect(await driven.advance()).toBe(1)
      }
      const count = countOf(driven.play)
      expect(count).toBe(3)
      const before = modelOf(workbench)
      const playBefore = storeOf(driven.play)
      expect(playBefore.definitions).toEqual(before.definitions)
      expect(idsAndTypes(playBefore)).toEqual(idsAndTypes(before))
      expect(componentsOf(before).find((component) => component.id === COLOR_COMPONENT)?.fields[COLOR_FIELD]).toBe(
        FIRST_COLOR,
      )

      const wish = newWishId()
      const sent = await workbench.input.submit(agentInputs.wish({ wish, text: 'add a speed and a second color' }))
      expect(sent).toMatchObject({ ok: true })
      await started.until(() => entryOf(wish)?.status === 'done', `the status done of ${wish}`, WAIT_MS)
      expect(started.lines).toContain(`wishem: agent: wish ${wish} done, 4 changes`)
      expect(entryOf(wish)).toMatchObject({ status: 'done', changes: 4 })
      const afterWish = modelOf(workbench)
      expect(afterWish.definitions.map((definition) => definition.label)).toContain('Speed')
      expect(componentsOf(afterWish).some((component) => component.id === COLOR_COMPONENT)).toBe(false)
      const addedId = componentsOf(afterWish).find(
        (component) => !componentsOf(before).some((old) => old.id === component.id),
      )?.id
      expect(addedId).toBeDefined()

      // The wish has four inputs: play applied the last one when it holds the model after the wish.
      await started.until(
        () => {
          const model = storeOf(driven.play)
          return (
            isEqual(model.definitions, afterWish.definitions) && isEqual(idsAndTypes(model), idsAndTypes(afterWish))
          )
        },
        'the definitions and components of the wish in play',
        WAIT_MS,
      )
      const playAfterWish = storeOf(driven.play)
      expect(playAfterWish.definitions).toEqual(afterWish.definitions)
      expect(playAfterWish.definitions.map((definition) => definition.label)).toContain('Speed')
      expect(
        playAfterWish.definitions.some((definition) => definition.fields.some((field) => field.label === 'alpha')),
      ).toBe(true)
      expect(idsAndTypes(playAfterWish)).toEqual(idsAndTypes(afterWish))
      expect(colorOf(playAfterWish, addedId ?? '')).toBe('#b91c1c')
      expect(countOf(driven.play)).toBe(count)
      expect(await driven.advance()).toBe(1)

      const undoSeq = agentOf(workbench).undo?.seq ?? 0
      expect(await workbench.input.submit(agentInputs.undo())).toMatchObject({ ok: true })
      await started.until(
        () => {
          const { undo } = agentOf(workbench)
          return undo !== undefined && undo.seq > undoSeq && undo.status === 'done'
        },
        'the undo done',
        WAIT_MS,
      )

      // The undo has several inputs: play applied the last one when it holds the model before the wish.
      await started.until(
        () => {
          const model = storeOf(driven.play)
          return (
            isEqual(model.definitions, playBefore.definitions) && isEqual(idsAndTypes(model), idsAndTypes(playBefore))
          )
        },
        'the components and definitions before the wish in play',
        WAIT_MS,
      )
      const afterUndo = modelOf(workbench)
      const playAfterUndo = storeOf(driven.play)
      expect(playAfterUndo.definitions).toEqual(playBefore.definitions)
      expect(idsAndTypes(playAfterUndo)).toEqual(idsAndTypes(playBefore))
      expect(colorOf(playAfterUndo, COLOR_COMPONENT)).toBe(FIRST_COLOR)
      expect(afterUndo.definitions).toEqual(before.definitions)
      expect(idsAndTypes(afterUndo)).toEqual(idsAndTypes(before))
      expect(componentsOf(afterUndo).find((component) => component.id === COLOR_COMPONENT)?.fields[COLOR_FIELD]).toBe(
        FIRST_COLOR,
      )
      // The count is live: it is the count before the wish plus the one step after it.
      expect(countOf(driven.play)).toBe(count + 1)
    },
  )
})
