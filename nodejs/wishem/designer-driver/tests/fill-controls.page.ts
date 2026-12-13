import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fillControl, listControls } from '../src/page-controls.ts'

/**
 * Runs in the browser container, started by fill-controls.run.ts (WISHEM_BROWSER_WS_ENDPOINT is set).
 * Each action runs in about 0.2 s, or in about 6 s when the value never comes. The limit of each test is 30 s. The limit of the setup is 60 s.
 */
const TEST_MS = 30_000
const SETUP_MS = 60_000

const HTML = `<!doctype html><html><body>
<div aria-label="Panel A">
  <label for="a-name">Name</label><input id="a-name" type="text" value="old">
  <label for="a-notes">Notes</label><textarea id="a-notes">old notes</textarea>
  <label for="a-count">Count</label><input id="a-count" type="number" min="0" max="9" value="1">
  <label for="a-kind">Kind</label>
  <select id="a-kind"><option value="g">Goat</option><option value="s">Sheep</option></select>
  <label for="a-speed">Speed</label><input id="a-speed" type="range" min="0" max="10" value="2">
  <label for="a-tint">Tint</label><input id="a-tint" type="color" value="#ff0000">
  <label for="a-locked">Locked</label><input id="a-locked" type="text" value="x" disabled>
  <label for="a-dup">Dup</label><input id="a-dup" type="text">
  <label for="a-picky">Picky</label><input id="a-picky" type="text" value="1">
  <label for="a-saved">Saved</label><input id="a-saved" type="text" value="">
  <input type="checkbox" aria-label="Flag"><button aria-label="Press">Press</button>
  <input type="text" aria-label="Hidden one" style="display:none">
</div>
<div aria-label="Panel B"><label for="b-dup">Dup</label><input id="b-dup" type="text"></div>
<button id="mood" role="combobox" aria-label="Mood" aria-expanded="false">Calm</button>
<ul id="moods" role="listbox" hidden>
  <li role="option">Calm</li><li role="option">Angry</li>
</ul>
<div id="vol" role="slider" tabindex="0" aria-label="Volume" aria-valuemin="0" aria-valuemax="10" aria-valuenow="3"></div>
<input id="find" role="combobox" aria-label="Find" type="text" value="">
<div aria-label="Late panel">
  <select id="l-kind" aria-label="Late kind"><option value="g">Goat</option><option value="s">Sheep</option></select>
  <input id="l-name" type="text" aria-label="Late name" value="old">
  <button id="l-mood" role="combobox" aria-label="Late mood">Calm</button>
  <ul id="l-moods" role="listbox" hidden><li role="option">Eager</li></ul>
  <div id="l-vol" role="slider" tabindex="0" aria-label="Late volume" aria-valuenow="3"></div>
</div>
<script>
  // Like a view that holds the value in the model: the control keeps the old value until LATE_MS.
  const LATE_MS = 500
  const later = (apply) => setTimeout(apply, LATE_MS)
  const controlled = (id) => {
    const element = document.getElementById(id)
    let held = element.value
    element.addEventListener(element.tagName === 'SELECT' ? 'change' : 'input', () => {
      const next = element.value
      element.value = held
      later(() => { element.value = held = next })
    })
  }
  controlled('l-kind')
  controlled('l-name')
  const lateMood = document.getElementById('l-mood'), lateMoods = document.getElementById('l-moods')
  lateMood.addEventListener('click', () => { lateMoods.hidden = false })
  lateMoods.firstElementChild.addEventListener('click', () => { lateMoods.hidden = true; later(() => { lateMood.textContent = 'Eager' }) })
  const lateVol = document.getElementById('l-vol')
  lateVol.addEventListener('keydown', (e) => {
    const next = Number(lateVol.getAttribute('aria-valuenow')) + (e.key === 'ArrowRight' ? 1 : -1)
    later(() => lateVol.setAttribute('aria-valuenow', String(next)))
  })
  document.getElementById('a-picky').addEventListener('blur', (e) => { if (!/^\\d+$/.test(e.target.value)) e.target.value = '1' })
  document.getElementById('a-saved').addEventListener('blur', (e) => { document.body.dataset.saved = e.target.value })
  document.getElementById('a-count').addEventListener('change', (e) => { document.body.dataset.count = e.target.value })
  document.getElementById('a-kind').addEventListener('change', (e) => { document.body.dataset.kind = e.target.value })
  document.getElementById('a-speed').addEventListener('input', (e) => { document.body.dataset.speed = e.target.value })
  document.getElementById('a-tint').addEventListener('input', (e) => { document.body.dataset.tint = e.target.value })
  const mood = document.getElementById('mood'), moods = document.getElementById('moods')
  mood.addEventListener('click', () => { moods.hidden = false })
  for (const li of moods.children) li.addEventListener('click', () => { mood.textContent = li.textContent; moods.hidden = true })
  const vol = document.getElementById('vol')
  vol.addEventListener('keydown', (e) => {
    const now = Number(vol.getAttribute('aria-valuenow'))
    if (e.key === 'ArrowRight') vol.setAttribute('aria-valuenow', String(Math.min(10, now + 1)))
    if (e.key === 'ArrowLeft') vol.setAttribute('aria-valuenow', String(Math.max(0, now - 1)))
  })
</script></body></html>`

const endpoint = process.env.WISHEM_BROWSER_WS_ENDPOINT
assert.ok(endpoint, 'WISHEM_BROWSER_WS_ENDPOINT is not set')
const browser = await chromium.connect(endpoint, { timeout: SETUP_MS })
const page = await browser.newPage()
await page.setContent(HTML)

const fill = (label: string, value: string, scope?: string) =>
  fillControl(page, { label, value, ...(scope === undefined ? {} : { in: scope }) })

const dataset = (key: string) => page.evaluate((name) => document.body.dataset[name], key)

const ok = (out: string) => ({ exitCode: 0, out })
const refusal = (err: string) => ({ exitCode: 1, out: '', err })

await test('sets a text field and saves it on blur', { timeout: TEST_MS }, async () => {
  assert.deepEqual(await fill('Name', 'new'), ok('fill: Name = new\n'))
  assert.equal(await page.locator('#a-name').inputValue(), 'new')
  assert.deepEqual(await fill('Saved', 'kept'), ok('fill: Saved = kept\n'))
  assert.equal(await dataset('saved'), 'kept')
})

await test('sets a text area', { timeout: TEST_MS }, async () => {
  assert.deepEqual(await fill('Notes', 'a b'), ok('fill: Notes = a b\n'))
  assert.equal(await page.locator('#a-notes').inputValue(), 'a b')
})

await test('sets a number field', { timeout: TEST_MS }, async () => {
  assert.deepEqual(await fill('Count', '7'), ok('fill: Count = 7\n'))
  assert.equal(await dataset('count'), '7')
})

await test('selects an item of a select by its text or its value', { timeout: TEST_MS }, async () => {
  assert.deepEqual(await fill('Kind', 'Sheep'), ok('fill: Kind = Sheep\n'))
  assert.equal(await dataset('kind'), 's')
  assert.deepEqual(await fill('Kind', 'g'), ok('fill: Kind = Goat\n'))
  assert.equal(await dataset('kind'), 'g')
})

await test('selects an item of a combobox with a popup', { timeout: TEST_MS }, async () => {
  assert.deepEqual(await fill('Mood', 'Angry'), ok('fill: Mood = Angry\n'))
  assert.equal(await page.locator('#mood').textContent(), 'Angry')
})

await test('types in a combobox that is a field', { timeout: TEST_MS }, async () => {
  assert.deepEqual(await fill('Find', 'goat'), ok('fill: Find = goat\n'))
})

await test('moves a slider with a range field', { timeout: TEST_MS }, async () => {
  assert.deepEqual(await fill('Speed', '8'), ok('fill: Speed = 8\n'))
  assert.equal(await dataset('speed'), '8')
})

await test('moves a slider with a role by the arrow keys', { timeout: TEST_MS }, async () => {
  assert.deepEqual(await fill('Volume', '6'), ok('fill: Volume = 6\n'))
  assert.deepEqual(await fill('Volume', '1'), ok('fill: Volume = 1\n'))
})

await test('sets a color field', { timeout: TEST_MS }, async () => {
  assert.deepEqual(await fill('Tint', '#00ff00'), ok('fill: Tint = #00ff00\n'))
  assert.equal(await dataset('tint'), '#00ff00')
})

await test(
  'refuses a name that no control has, also a button, a check box, and a hidden field',
  { timeout: TEST_MS },
  async () => {
    for (const name of ['Nothing', 'Press', 'Flag', 'Hidden one']) {
      assert.deepEqual(await fill(name, 'x'), refusal(`fill: no control has the name "${name}"`))
    }
  },
)

await test('refuses a name that two controls have, and accepts it with --in', { timeout: TEST_MS }, async () => {
  assert.deepEqual(await fill('Dup', 'x'), refusal('fill: 2 controls have the name "Dup"; use --in'))
  assert.deepEqual(await fill('Dup', 'x', 'Panel B'), ok('fill: Dup = x\n'))
  assert.equal(await page.locator('#a-dup').inputValue(), '')
})

await test('refuses a scope that two elements have, or that none has', { timeout: TEST_MS }, async () => {
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<div aria-label="Twin"></div><div aria-label="Twin"></div>')
  })
  assert.deepEqual(await fill('Name', 'x', 'Twin'), refusal('fill: 2 elements have the name "Twin"'))
  assert.deepEqual(await fill('Name', 'x', 'Void'), refusal('fill: no control has the name "Name"'))
})

await test('refuses a control that is disabled', { timeout: TEST_MS }, async () => {
  assert.deepEqual(await fill('Locked', 'y'), refusal('fill: the control "Locked" is not enabled'))
  assert.equal(await page.locator('#a-locked').inputValue(), 'x')
})

const LATE: [string, string, string][] = [
  ['Late kind', 'Sheep', 'a select'],
  ['Late name', 'new', 'a text field'],
  ['Late mood', 'Eager', 'a combobox with a popup'],
  ['Late volume', '5', 'a slider with a role'],
]
for (const [label, value, what] of LATE) {
  await test(`waits for the value that the page applies late: ${what}`, { timeout: TEST_MS }, async () => {
    assert.deepEqual(await fill(label, value), ok(`fill: ${label} = ${value}\n`))
  })
}

const NOT_ACCEPTED: [string, string, string][] = [
  ['Count', 'abc', '7'],
  ['Kind', 'Cow', 'Goat'],
  ['Mood', 'Sad', 'Angry'],
  ['Tint', 'green', '#00ff00'],
  ['Speed', '99', '10'],
  ['Volume', '99', '10'],
  ['Picky', 'abc', '1'],
]
for (const [label, value, after] of NOT_ACCEPTED) {
  await test(`refuses the value that ${label} does not accept: ${value}`, { timeout: TEST_MS }, async () => {
    assert.deepEqual(
      await fill(label, value),
      refusal(`fill: the control "${label}" does not accept "${value}"; it has "${after}"`),
    )
  })
}

await test(
  'lists the visible controls with name, kind, and value, and none that is hidden or not a field',
  { timeout: TEST_MS },
  async () => {
    const controls = await listControls(page, {})
    assert.equal(controls.exitCode, 0)
    const lines = controls.out.trimEnd().split('\n')
    for (const line of [
      'Name [text] = new',
      'Notes [textarea] = a b',
      'Count [number] = 7',
      'Kind [select] = Goat',
      'Mood [combobox] = Angry',
      'Speed [slider] = 10',
      'Volume [slider] = 10',
      'Tint [color] = #00ff00',
      'Locked [text] = x [disabled]',
    ]) {
      assert.ok(lines.includes(line), `${line} is in the list: ${controls.out}`)
    }
    assert.equal(lines.filter((line) => line.startsWith('Dup ')).length, 2)
    assert.ok(!controls.out.includes('Hidden one') && !controls.out.includes('Flag'))
  },
)

await test('limits the list with --in, and prints none for an empty scope', { timeout: TEST_MS }, async () => {
  assert.deepEqual(await listControls(page, { in: 'Panel B' }), ok('Dup [text] = x\n'))
  assert.deepEqual(await listControls(page, { in: 'Void' }), ok('controls: none\n'))
})

await browser.close()
