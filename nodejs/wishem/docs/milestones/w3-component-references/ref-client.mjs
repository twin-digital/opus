// A client of the link of a running workbench, for the component references of the guide of W3.
// Usage: node ref-client.mjs [--url <address>] STEP...
// Steps:
//   print                         the workbench Generator, the product Picture and Plain and Pointer, and the update part
//   send:<name>                   input update/send with the event name, for the component Generator
//   target:<picture|plain|none>   set the field target of the Generator to the component of the product, or clear it

//   remove:<picture|plain>        input product/remove-component for the component of the product
//   pointer:<spare|picture>       set the field target of the product Pointer to the product component
//   resume                        input update/resume
// A step that fails prints a line that starts with `refused:`.
// The file uses the package '@thrashplay/wishem-hub', after its build.
import { parseArgs } from 'node:util'
import { openLink, webSocketChannel } from '../../../hub/dist/index.js'

const { values, positionals: steps } = parseArgs({
  options: { url: { type: 'string', default: 'ws://127.0.0.1:4747/link' } },
  allowPositionals: true,
})
const link = await openLink(await webSocketChannel(new WebSocket(values.url)), [
  { id: `ref-${process.pid}`, kind: 'input' },
])
const port = link.ports[`ref-${process.pid}`]

const ids = {
  generator: 'c_44444444-4444-4444-8444-cccccccccccc',
  generatorTarget: 'fld_44444444-4444-4444-8444-bbbbbbbbbbbb',
  picture: 'c_11111111-1111-4111-8111-bbbbbbbbbbbb',
  pictureImage: 'fld_11111111-1111-4111-8111-aaaaaaaaaaaa',
  plain: 'c_22222222-2222-4222-8222-bbbbbbbbbbbb',
  pointer: 'c_33333333-3333-4333-8333-bbbbbbbbbbbb',
  pointerTarget: 'fld_33333333-3333-4333-8333-aaaaaaaaaaaa',
  spare: 'c_66666666-6666-4666-8666-bbbbbbbbbbbb',
}
const submit = async (input) => {
  const result = await port.submit(input)
  return result.ok ? 'ok' : (
      `refused: ${result.reason} ${result.problems?.map((p) => p.message).join('; ') ?? result.message ?? ''}`
    )
}
const find = (model, id) =>
  model.entities.flatMap((entity) => entity.components).find((component) => component.id === id)
const show = (model, id) => {
  const component = find(model, id)
  if (component === undefined) return 'none'
  const type = model.definitions.find((definition) => definition.id === component.type)
  const fields = Object.entries(component.fields).map(([field, value]) => {
    const label = type.fields.find((candidate) => candidate.id === field)?.label ?? field
    return `${label}=${JSON.stringify(value).replace(/^"(c_[0-9a-f]{4}).*"$/, '"$1…"')}`
  })
  return `${type.label}[${fields.join(' ')}]`
}

for (const step of steps) {
  const [name, ...rest] = step.split(':')
  const arg = rest.join(':')
  if (name === 'print') {
    const state = port.read()
    console.log(`workbench: ${show(state.store, ids.generator)}`)
    for (const id of [ids.picture, ids.plain, ids.pointer, ids.spare]) {
      console.log(`product: ${show(state.product, id)}`)
    }
    const { fault, reloadError, version } = state.update
    console.log(
      `update: version ${version}, fault ${fault === null ? 'none' : JSON.stringify(fault.message ?? fault)}, reload error ${reloadError === null ? 'none' : JSON.stringify(reloadError.message ?? reloadError)}`,
    )
  } else if (name === 'send') {
    console.log(step, await submit({ type: 'update/send', payload: { component: ids.generator, name: arg } }))
  } else if (name === 'target') {
    const value = { picture: ids.picture, plain: ids.plain }[arg]
    console.log(
      step,
      await submit(
        value === undefined ?
          { type: 'store/clear-field', payload: { component: ids.generator, field: ids.generatorTarget } }
        : { type: 'store/set-field', payload: { component: ids.generator, field: ids.generatorTarget, value } },
      ),
    )
  } else if (name === 'remove') {
    const component = { picture: ids.picture, plain: ids.plain }[arg]
    console.log(step, await submit({ type: 'product/remove-component', payload: { component } }))
  } else if (name === 'pointer') {
    const value = { spare: ids.spare, picture: ids.picture }[arg]
    console.log(
      step,
      await submit({ type: 'product/set-field', payload: { component: ids.pointer, field: ids.pointerTarget, value } }),
    )
  } else if (name === 'resume') {
    console.log(step, await submit({ type: 'update/resume' }))
  } else if (name === 'wait') {
    await new Promise((resolve) => setTimeout(resolve, Number(arg)))
  } else {
    console.error(`unknown step: ${step}`)
    process.exitCode = 2
    break
  }
}
process.exit(process.exitCode ?? 0)
