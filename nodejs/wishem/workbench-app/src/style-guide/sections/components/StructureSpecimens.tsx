import type { ReactNode } from 'react'
import { RemoveCheck, type RemoveCheckProps } from '../../../components/RemoveCheck.js'
import type { RemovalHolder } from '../../../components/removal.js'
import { Specimen } from '../../Specimen.js'

const noop = () => undefined

const holder = (patch: Partial<RemovalHolder>): RemovalHolder => ({
  store: 'product',
  ownerKind: 'entity',
  owner: 'e_0f1e2d3c-4b5a-4968-8776-655443322110',
  ownerText: 'Link · e_0f1e2d3c',
  component: 'c_8e2a5c71-3b9f-4d2e-9a10-5c6d7e8f9a0b',
  field: 'fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f',
  fieldLabel: 'to',
  ...patch,
})

const Box = ({ children }: { children: ReactNode }) => <div className='bg-surface p-3'>{children}</div>

const Check = (props: Partial<RemoveCheckProps>) => (
  <Box>
    <RemoveCheck
      kind='component'
      name='Counter'
      shortId='c_3b9f1d2e'
      impact={{ values: 2, blocking: [], broken: [] }}
      store='product'
      onCancel={noop}
      onRemove={noop}
      onSelectHolder={noop}
      {...props}
    />
  </Box>
)

const broken = [
  holder({ store: 'store', fieldLabel: 'target', ownerText: 'Generator · e_0f1e2d3c' }),
  holder({ store: 'product', fieldLabel: 'next', ownerText: 'Counter, Color · e_99969ed3' }),
]
const blocking = [
  holder({}),
  holder({ owner: 'e_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d', ownerText: 'Chain · e_1a2b3c4d', fieldLabel: 'all' }),
  holder({ ownerKind: 'asset', ownerText: 'iron-ring · a_5f0e1d2c', fieldLabel: 'owner' }),
]
const longName = 'A very long name of an entity that wraps in a narrow column with no break point at all'

/**
 * The remove check: with values, with a field that it breaks, with a blocking field, while it waits, with a refusal,
 * and in a narrow column.
 */
export const StructureSpecimens = () => (
  <div className='grid gap-4'>
    <Specimen label='Remove check, values'>
      <Check />
    </Specimen>
    <Specimen label='Remove check, a field that it breaks'>
      <Check impact={{ values: 1, blocking: [], broken }} />
    </Specimen>
    <Specimen label='Remove check, a blocking field'>
      <Check kind='entity' name='Counter, Color' shortId='e_99969ed3' impact={{ values: 2, blocking, broken: [] }} />
    </Specimen>
    <Specimen label='Remove check, removing'>
      <Check removing />
    </Specimen>
    <Specimen label='Remove check, refused'>
      <Check error='No entity has the ID "e_00000000-0000-4000-8000-000000000000"' />
    </Specimen>
    <Specimen label='Remove check, narrow'>
      <div className='w-[390px]' data-testid='remove-check-narrow'>
        <Check
          kind='entity'
          name={longName}
          shortId='e_99969ed3'
          impact={{
            values: 2,
            blocking: [
              holder({ ownerText: `${longName} · e_1a2b3c4d`, fieldLabel: 'reference-field-with-a-long-label' }),
            ],
            broken,
          }}
        />
      </div>
    </Specimen>
  </div>
)
