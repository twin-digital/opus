// A client of the link of a running workbench. It does the steps that its arguments name, in order, and prints the result of each one.
// Usage: node link-client.mjs [--url <address>] STEP...
// Steps: print, title:<text>, send:<name>, start, run, pause, tick:<count>, rewind:<count>, resume, stop,
//        toggle-entity:<on|off>, toggle-component:<Counter|Color>:<on|off>, wait:<ms>
// The file uses the packages '@thrashplay/wishem-hub', '@thrashplay/wishem-clock', and '@thrashplay/wishem-construct-manager', after their build.
import { parseArgs } from 'node:util'
import { openLink, webSocketChannel } from '../../../hub/dist/index.js'
import { timeInputs } from '../../../clock/dist/index.js'
import { constructInputs } from '../../../construct-manager/dist/index.js'

const { values, positionals: steps } = parseArgs({
  options: { url: { type: 'string', default: 'ws://127.0.0.1:4747/link' } },
  allowPositionals: true,
})

const open = async (url, id) => {
  const link = await openLink(await webSocketChannel(new WebSocket(url)), [{ id, kind: 'input' }])
  return { link, port: link.ports[id] }
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const until = async (check) => {
  for (let i = 0; i < 100; i++) {
    const value = check()
    if (value) return value
    await sleep(100)
  }
  throw new Error('timeout')
}

const { link: workbenchLink, port: workbench } = await open(values.url, `client-${process.pid}`)
const entry = () => workbench.read().constructs.constructs.play
const fieldsOf = (component, definitions) => {
  const type = definitions.find((definition) => definition.id === component.type)
  const named = Object.entries(component.fields).map(([id, value]) => {
    const field = type?.fields.find((candidate) => candidate.id === id)
    return `${field?.label ?? id}=${JSON.stringify(value)}`
  })
  return `${type?.label ?? component.type}${component.enabled ? '' : ' (disabled)'}[${named.join(' ')}]`
}
const updateText = (update) =>
  update === undefined ? 'update: no part' : (
    `update: version ${update.version}, fault ${update.fault === null ? 'none' : JSON.stringify(update.fault.message ?? update.fault)}, reload error ${update.reloadError === null ? 'none' : JSON.stringify(update.reloadError.message ?? update.reloadError)}`
  )

let play
const connectPlay = async () => {
  const url = await until(() => entry()?.status === 'running' && entry().link)
  if (play === undefined) play = await open(url, `play-${process.pid}`)
  return play.port
}
const submit = async (port, input) => {
  const result = await port.submit(input)
  return result.ok ? 'ok' : (
      `refused: ${result.reason} ${result.problems?.map((problem) => problem.message).join('; ') ?? result.message ?? ''}`
    )
}
const send = async (input) => {
  const before = entry()?.lastSend?.seq ?? 0
  const result = await submit(workbench, constructInputs.send('play', input))
  const last = await until(() => (entry()?.lastSend?.seq ?? 0) > before && entry().lastSend)
  return `${result}, result ${last.result.ok ? 'ok' : `refused: ${last.result.reason}`}`
}

for (const step of steps) {
  const [name, ...rest] = step.split(':')
  const arg = rest.join(':')
  if (name === 'print') {
    const state = workbench.read()
    const definitions = state.store.definitions
    for (const entity of state.store.entities) {
      console.log(`workbench: ${entity.components.map((component) => fieldsOf(component, definitions)).join(' ')}`)
    }
    console.log(updateText(state.update))
    const play = state.constructs.constructs.play
    console.log(
      `play: ${play === undefined ? 'not started' : `${play.status}${play.time === undefined ? '' : `, time ${play.time}`}`}`,
    )
    if (play?.status === 'running') {
      const port = await connectPlay()
      const live = port.read()
      for (const entity of live.store.entities) {
        console.log(
          `product: ${entity.enabled ? '' : '(disabled) '}${entity.components.map((component) => fieldsOf(component, live.store.definitions)).join(' ')}`,
        )
      }
      console.log(updateText(live.update))
    }
  } else if (name === 'title') {
    const [entity] = workbench.read().store.entities
    const [component] = entity.components
    const field = Object.keys(component.fields)[0]
    console.log(
      `title:${arg}`,
      await submit(workbench, { type: 'store/set-field', payload: { component: component.id, field, value: arg } }),
    )
  } else if (name === 'send') {
    const [entity] = workbench.read().store.entities
    console.log(
      `send:${arg}`,
      await submit(workbench, { type: 'update/send', payload: { component: entity.components[0].id, name: arg } }),
    )
  } else if (name === 'start' || name === 'run') {
    console.log(step, await submit(workbench, constructInputs.start('play', { running: name === 'run' })))
    await connectPlay()
  } else if (name === 'stop') {
    console.log(step, await submit(workbench, constructInputs.stop('play')))
    await until(() => entry()?.status === 'stopped')
  } else if (name === 'pause') {
    console.log(step, await send(timeInputs.setRunning(false)))
  } else if (name === 'resume') {
    console.log(step, await send({ type: 'update/resume' }))
  } else if (name === 'tick') {
    for (let i = 0; i < Number(arg); i++) console.log(`tick ${i + 1}`, await send(timeInputs.advance(50)))
  } else if (name === 'rewind') {
    console.log(step, await submit(workbench, constructInputs.rewind({ construct: 'play', ticks: Number(arg) })))
    await sleep(500)
  } else if (name === 'toggle-entity') {
    const port = await connectPlay()
    const [entity] = port.read().store.entities
    console.log(
      step,
      await send({ type: 'store/set-entity-enabled', payload: { entity: entity.id, enabled: arg === 'on' } }),
    )
  } else if (name === 'toggle-component') {
    const port = await connectPlay()
    const { store } = port.read()
    const [label, flag] = rest
    const type = store.definitions.find((definition) => definition.label === label)
    const component = store.entities[0].components.find((candidate) => candidate.type === type.id)
    console.log(
      step,
      await send({ type: 'store/set-component-enabled', payload: { component: component.id, enabled: flag === 'on' } }),
    )
  } else if (name === 'wait') {
    await sleep(Number(arg))
  } else {
    console.error(`unknown step: ${step}`)
    process.exitCode = 2
    break
  }
}
play?.link.close()
workbenchLink.close()
