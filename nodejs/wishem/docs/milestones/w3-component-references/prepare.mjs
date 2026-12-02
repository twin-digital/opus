// Writes the copies of the model folders and of the script folders that the guide of W3 uses.
// Usage: node prepare.mjs <folder>
// Result: <folder>/product, <folder>/model, <folder>/pscripts, <folder>/wscripts. The command replaces files of those folders.
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const [folder] = process.argv.slice(2)
if (folder === undefined) throw new Error('usage: node prepare.mjs <folder>')
const root = resolve(import.meta.dirname, '../../..')
const copy = (from, to) => cpSync(join(root, from), join(folder, to), { recursive: true, force: true })
const json = (path, value) => writeFileSync(join(folder, path), `${JSON.stringify(value, null, 2)}\n`)
const text = (path, value) => writeFileSync(join(folder, path), value)

mkdirSync(folder, { recursive: true })
copy('sample-product/model', 'product')
copy('workbench/model', 'model')
copy('sample-product/scripts', 'pscripts')
copy('workbench/scripts', 'wscripts')

// A PNG of 1 pixel. The product folder keeps its bytes under the hash.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)
const HASH = `sha256-${createHash('sha256').update(PNG).digest('hex')}`
const id = {
  picture: 'ct_11111111-1111-4111-8111-111111111111',
  plain: 'ct_22222222-2222-4222-8222-222222222222',
  pointer: 'ct_33333333-3333-4333-8333-333333333333',
  generator: 'ct_44444444-4444-4444-8444-444444444444',
  pictureImage: 'fld_11111111-1111-4111-8111-aaaaaaaaaaaa',
  plainImage: 'fld_22222222-2222-4222-8222-aaaaaaaaaaaa',
  pointerTarget: 'fld_33333333-3333-4333-8333-aaaaaaaaaaaa',
  generatorPrompt: 'fld_44444444-4444-4444-8444-aaaaaaaaaaaa',
  generatorTarget: 'fld_44444444-4444-4444-8444-bbbbbbbbbbbb',
  pictureComponent: 'c_11111111-1111-4111-8111-bbbbbbbbbbbb',
  plainComponent: 'c_22222222-2222-4222-8222-bbbbbbbbbbbb',
  pointerComponent: 'c_33333333-3333-4333-8333-bbbbbbbbbbbb',
  generatorComponent: 'c_44444444-4444-4444-8444-cccccccccccc',
}
const requires = [{ name: 'image', type: 'bytes', accept: 'image/*' }]
const component = (cid, type, fields) => ({ id: cid, type, enabled: true, fields })

// The product: a Picture, a Plain component with a string field "image", and a Pointer that refers to the Picture.
json(`product/definitions/${id.picture}.json`, {
  id: id.picture,
  label: 'Picture',
  fields: [{ id: id.pictureImage, label: 'image', type: 'bytes', accept: ['image/*'] }],
})
json(`product/definitions/${id.plain}.json`, {
  id: id.plain,
  label: 'Plain',
  fields: [{ id: id.plainImage, label: 'image', type: 'string' }],
})
json(`product/definitions/${id.pointer}.json`, {
  id: id.pointer,
  label: 'Pointer',
  fields: [{ id: id.pointerTarget, label: 'target', type: 'component', requires }],
})
const product = JSON.parse(readFileSync(join(folder, 'product/state.json'), 'utf8'))
product.entities.push(
  {
    id: 'e_11111111-1111-4111-8111-cccccccccccc',
    enabled: true,
    components: [component(id.pictureComponent, id.picture, {})],
  },
  {
    id: 'e_22222222-2222-4222-8222-cccccccccccc',
    enabled: true,
    components: [component(id.plainComponent, id.plain, {})],
  },
  {
    id: 'e_33333333-3333-4333-8333-cccccccccccc',
    enabled: true,
    components: [component(id.pointerComponent, id.pointer, { [id.pointerTarget]: id.pictureComponent })],
  },
)
product.entities.push({
  id: 'e_55555555-5555-4555-8555-cccccccccccc',
  enabled: true,
  components: [component('c_55555555-5555-4555-8555-bbbbbbbbbbbb', id.picture, { [id.pictureImage]: HASH })],
})
product.entities.push({
  id: 'e_66666666-6666-4666-8666-cccccccccccc',
  enabled: true,
  components: [component('c_66666666-6666-4666-8666-bbbbbbbbbbbb', id.picture, {})],
})
json('product/state.json', product)
mkdirSync(join(folder, 'product/.wishem/blobs'), { recursive: true })
writeFileSync(join(folder, 'product/.wishem/blobs', HASH), PNG)
json('pscripts/Pointer.script.json', { componentType: id.pointer, props: { target: id.pointerTarget } })
text(
  'pscripts/Pointer.ts',
  `export default {\n  'time/advance': () => ({ through: { target: { image: '${HASH}' } } }),\n}\n`,
)

// The workbench: a Generator whose field "target" refers to a product component that has a bytes field "image".
json(`model/definitions/${id.generator}.json`, {
  id: id.generator,
  label: 'Generator',
  fields: [
    { id: id.generatorPrompt, label: 'prompt', type: 'string' },
    { id: id.generatorTarget, label: 'target', type: 'component', requires },
  ],
})
const model = JSON.parse(readFileSync(join(folder, 'model/state.json'), 'utf8'))
model.entities.push({
  id: 'e_44444444-4444-4444-8444-dddddddddddd',
  enabled: true,
  components: [component(id.generatorComponent, id.generator, { [id.generatorTarget]: id.pictureComponent })],
})
json('model/state.json', model)
json('wscripts/Generator.script.json', {
  componentType: id.generator,
  props: { prompt: id.generatorPrompt, target: id.generatorTarget },
})
text(
  'wscripts/Generator.ts',
  `export default {\n  generate: () => ({ through: { target: { image: '${HASH}' } } }),\n}\n`,
)
console.log(`prepared ${folder}: product, model, pscripts, wscripts`)
