import type { Id } from '@thrashplay/wishem-core'

/**
 * The source of the inputs of the reconciler.
 */
export const RECONCILER_SOURCE = 'reconciler'

// The IDs are in each project that uses a stage type of Wishem. Do not change an ID.

export const FILE_TYPE: Id = 'ct_86f06e9d-5c41-48e8-88ae-4010db68521d'
export const RESULT_TYPE: Id = 'ct_6f6f96f8-e2a6-4397-812a-cabab2c244ae'

/**
 * The field IDs of the stage type `File`.
 */
export const FILE_FIELDS = {
  name: 'fld_922ddcee-6fbd-48cf-b942-99e432bb5759',
  input: 'fld_f12f4343-5da0-4f0f-920d-52939a19c5ca',
  output: 'fld_d6513591-2b0a-4f2c-940d-a4aba7331056',
  runs: 'fld_86e79cb4-ff98-46d9-94ec-16e41ac168be',
  run: 'fld_ef11903e-b8cd-46ee-ba71-2118ebd67b28',
  made: 'fld_a083db70-0893-4084-96dc-ce02c814e668',
  taken: 'fld_9dce3eff-1386-4bc4-8705-210a8c4f37d5',
  problem: 'fld_78d9d83a-a2c3-426a-b5da-954ed9ed3feb',
  spent: 'fld_096791e6-996d-494c-8807-7fe3988597fc',
  file: 'fld_fcf8662c-f25e-4ba8-8e5f-607ed0d888ac',
} as const

/**
 * The field IDs of the stage type `Result`.
 */
export const RESULT_FIELDS = {
  name: 'fld_901c58f2-76b6-442e-ba9a-fcd27a71efc3',
  input: 'fld_6ca8059f-d913-407c-8783-0973ce95dfca',
  output: 'fld_ffff8bcf-4d3c-4971-8348-9b586d05269f',
  runs: 'fld_d61b82f3-bc74-4c64-a4fa-63009ed83152',
  run: 'fld_ac759f42-cfa4-43cc-976c-3ebcd3b7e383',
  made: 'fld_faa87700-4eba-4c37-9043-2bfeea4ceadd',
  taken: 'fld_7b7d1af1-3a1e-4d99-8290-1fc8f5959b91',
  problem: 'fld_194c3fcd-f956-408c-b4f1-6d28331775f7',
  spent: 'fld_5bc57b48-22e1-484a-b5a4-cfe0262dd45f',
  target: 'fld_7cf102c1-6b94-4c96-a2e1-3e001012eae5',
  pick: 'fld_3fc4c68a-fb69-40a6-8fdf-209eb9aecfef',
  pushed: 'fld_a52d9682-6622-42bf-8927-010234ccbbf6',
  sized: 'fld_b80fe031-c4d9-42e5-95d1-5465ca5c7434',
} as const
