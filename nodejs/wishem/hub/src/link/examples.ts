import type { ClientMessage, HubMessage } from './messages.js'
import type { Patch } from './patch.js'

/**
 * The messages of the full example in `LINK.md`. Each JSON block of that document is one of these values.
 */
export const examples = {
  hello: {
    t: 'hello',
    protocol: 2,
    subsystems: [
      { id: 'page', kind: 'output' },
      { id: 'page-controls', kind: 'input' },
    ],
  },
  welcome: { t: 'welcome', protocol: 2, status: 'running', seq: 3, state: { counter: { count: 6 } } },
  submit: {
    t: 'submit',
    request: 1,
    subsystem: 'page-controls',
    input: { type: 'counter/add', payload: { by: 2 } },
  },
  applied: {
    t: 'applied',
    input: { seq: 4, source: 'page-controls', type: 'counter/add', payload: { by: 2 } },
    parts: { counter: { count: 8 } },
    patches: {},
  },
  appliedPatch: {
    t: 'applied',
    input: { seq: 4, source: 'page-controls', type: 'counter/add', payload: { by: 2 } },
    parts: {},
    patches: { counter: { s: { count: 8 } } },
  },
  result: { t: 'result', request: 1, result: { ok: true, seq: 4 } },
  rejected: {
    t: 'result',
    request: 2,
    result: {
      ok: false,
      reason: 'invalid',
      problems: [{ message: 'The number is negative.', path: ['payload', 'by'] }],
    },
  },
  failed: { t: 'result', request: 3, error: 'The model subsystem failed.' },
  started: { t: 'event', event: 'started' },
  stopping: { t: 'event', event: 'stopping' },
  rewind: {
    t: 'submit',
    request: 5,
    subsystem: 'page-controls',
    input: { type: 'hub/rewind', payload: { seq: 2 } },
  },
  rewound: {
    t: 'applied',
    input: { seq: 5, source: 'page-controls', type: 'hub/rewind', payload: { seq: 2 } },
    parts: {},
    patches: { counter: { s: { count: 4 } } },
  },
  rewindResult: { t: 'result', request: 5, result: { ok: true, seq: 5 } },
  rewindRejected: {
    t: 'result',
    request: 6,
    result: {
      ok: false,
      reason: 'invalid',
      problems: [{ message: 'The target must be an integer from 0 to 5.', path: ['payload', 'seq'] }],
    },
  },
  refusedHub: { t: 'refused', reason: 'id-in-use', message: 'A subsystem ID is in use.' },
  refused: {
    t: 'refused',
    reason: 'version',
    message: 'The hub supports protocol version 2, not 1.',
    supported: [2],
  },
} satisfies Record<string, ClientMessage | HubMessage>

/**
 * The patches of the section "A patch" of `LINK.md`. Each patch changes `before` into `after`.
 */
export const patchExamples: readonly { name: string; before: unknown; patch: Patch; after: unknown }[] = [
  {
    name: 'A field of a component',
    before: { entities: [{ id: 'e1', fields: { x: 1, y: 2 } }] },
    patch: { p: { entities: { p: { '0': { p: { fields: { s: { x: 5 } } } } } } } },
    after: { entities: [{ id: 'e1', fields: { x: 5, y: 2 } }] },
  },
  {
    name: 'A key is removed and a key is added',
    before: { a: 1, b: 2 },
    patch: { d: ['a'], s: { c: 3 } },
    after: { b: 2, c: 3 },
  },
  {
    name: 'A list grows',
    before: { log: ['a', 'b'] },
    patch: { p: { log: { n: 3, s: { '2': 'c' } } } },
    after: { log: ['a', 'b', 'c'] },
  },
  {
    name: 'A list gets shorter',
    before: { log: ['a', 'b', 'c'] },
    patch: { p: { log: { n: 1 } } },
    after: { log: ['a'] },
  },
  {
    name: 'Two new keys',
    before: { a: 1 },
    patch: { s: { c: 3, b: 2 } },
    after: { a: 1, c: 3, b: 2 },
  },
  {
    name: 'A value of an existing key',
    before: { a: 1, b: 2 },
    patch: { s: { a: 9 } },
    after: { a: 9, b: 2 },
  },
  {
    name: 'A list in a list',
    before: {
      grid: [
        [1, 2],
        [3, 4],
      ],
    },
    patch: { p: { grid: { p: { '1': { s: { '0': 7 } } } } } },
    after: {
      grid: [
        [1, 2],
        [7, 4],
      ],
    },
  },
  {
    name: 'A list and an object become empty',
    before: { list: [1], map: { a: 1 } },
    patch: { p: { list: { n: 0 }, map: { d: ['a'] } } },
    after: { list: [], map: {} },
  },
  {
    name: 'An empty list and an empty object get a value',
    before: { list: [], map: {} },
    patch: { p: { list: { n: 1, s: { '0': [] } }, map: { s: { a: {} } } } },
    after: { list: [[]], map: { a: {} } },
  },
  {
    name: 'A key of an object that looks like an index',
    before: { '1': 'a', '2': 'b', name: 'c' },
    patch: { d: ['2'], s: { '1': 'd' } },
    after: { '1': 'd', name: 'c' },
  },
  {
    name: 'The key __proto__',
    before: { a: 1 },
    patch: { s: { ['__proto__']: { x: 1 } } },
    after: { a: 1, ['__proto__']: { x: 1 } },
  },
]

/**
 * The malformed patches of the section "A patch" of `LINK.md`. No patch applies to its `before`.
 */
export const malformedPatches: readonly { name: string; before: unknown; patch: unknown }[] = [
  { name: 'A patch that is not an object', before: { a: 1 }, patch: 1 },
  { name: 'An empty patch', before: { a: 1 }, patch: {} },
  { name: 'An unknown key of a patch', before: { a: 1 }, patch: { x: 1 } },
  { name: 'A target that is not an object or an array', before: 1, patch: { s: { a: 2 } } },
  { name: 'A length for an object', before: { a: 1 }, patch: { n: 0 } },
  { name: 'A length that is negative', before: [1], patch: { n: -1 } },
  { name: 'A length that is not an integer', before: [1], patch: { n: 0.5 } },
  { name: 'A length above 2^53 - 1', before: [1], patch: { n: 9007199254740992 } },
  { name: 'A removed key of an array', before: [1], patch: { d: ['0'] } },
  { name: 'A list of removed keys that is not a list', before: { a: 1 }, patch: { d: 'a' } },
  { name: 'A removed key that is not a text', before: { '1': 1 }, patch: { d: [1] } },
  { name: 'A repeated removed key', before: { a: 1 }, patch: { d: ['a', 'a'] } },
  { name: 'A key p that is not an object', before: [[1]], patch: { p: [{ n: 0 }] } },
  { name: 'A key s that is not an object', before: [1], patch: { s: [2] } },
  { name: 'A key in d and s', before: { a: 1 }, patch: { d: ['a'], s: { a: 2 } } },
  { name: 'A key in d and p', before: { a: [1] }, patch: { d: ['a'], p: { a: { n: 0 } } } },
  { name: 'A key in p and s', before: { a: [1] }, patch: { p: { a: { n: 0 } }, s: { a: 2 } } },
  { name: 'A removed key that does not exist', before: { a: 1 }, patch: { d: ['b'] } },
  { name: 'A patch for a key that does not exist', before: { a: { x: 1 } }, patch: { p: { b: { s: { x: 2 } } } } },
  { name: 'A patch for a child that is not an object', before: { a: 1 }, patch: { p: { a: { s: { x: 2 } } } } },
  { name: 'An index with a leading zero', before: [1, 2], patch: { s: { '01': 3 } } },
  { name: 'An index with a sign', before: [1, 2], patch: { s: { '+1': 3 } } },
  { name: 'An index past the end', before: { list: [1, 2] }, patch: { p: { list: { s: { '2': 3 } } } } },
  { name: 'An index past the new length', before: [1, 2], patch: { n: 1, s: { '1': 3 } } },
  { name: 'A longer list with a hole', before: { list: [1] }, patch: { p: { list: { n: 3, s: { '2': 3 } } } } },
]
