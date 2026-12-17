import type { Id } from '@thrashplay/wishem-core'

/**
 * The source of the inputs of the reconciler.
 */
export const RECONCILER_SOURCE = 'reconciler'

// The IDs are in each project that uses a stage type of Wishem. Do not change an ID.

export const ASSET_TYPE: Id = 'ct_827c3d8d-60a5-449f-9481-ac95b93c539f'
export const FILE_TYPE: Id = 'ct_86f06e9d-5c41-48e8-88ae-4010db68521d'
export const GENERATE_TYPE: Id = 'ct_82658058-3bb0-4e83-aa2d-38a5c51fb7b1'
export const PIPELINE_TYPE: Id = 'ct_6f6f96f8-e2a6-4397-812a-cabab2c244ae'
export const SERVICES_TYPE: Id = 'ct_43f2b68c-45f5-4951-9028-de96c885e98e'

/**
 * The field IDs of the stage type `Asset`.
 */
export const ASSET_FIELDS = {
  name: 'fld_1958862c-b808-4b03-9513-7b8d94bc39f5',
  input: 'fld_68b24101-4e7d-4bf1-8925-cd6ff24a3078',
  output: 'fld_8be2eee1-8917-469d-82ba-730b1ed9fe4f',
  runs: 'fld_fa6dabe5-47d0-44fa-9e99-5ada20334c57',
  run: 'fld_cc3747c0-d7a5-475a-914e-d66918b12d64',
  made: 'fld_660508d7-d7d1-42b0-80a0-00ce43b01d8b',
  taken: 'fld_99f8e20b-d606-4820-9de1-b95c2689051f',
  problem: 'fld_1d56782a-023b-418c-ab2a-2089a84cc637',
  spent: 'fld_3c90ee09-76cf-4b1b-aeb8-69d33abab0e9',
  asset: 'fld_3be0d786-672a-4a0b-8e45-4382466c15e0',
} as const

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
 * The field IDs of the type `Pipeline`.
 */
export const PIPELINE_FIELDS = {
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
  stages: 'fld_b0ac0c80-08ac-402e-a6cd-26ccb9d5b619',
  width: 'fld_d56abcbb-f565-49b0-b3e4-27c20c5ac270',
  height: 'fld_2ba74cfe-77f6-4208-af09-0c87890642ed',
  blank: 'fld_9119eda1-ed4a-4bf9-ba5b-316457cfee95',
  hold: 'fld_762b27e0-7fcf-43d8-beb9-1676b267603f',
} as const

/**
 * The field IDs of the stage type `Generate`.
 */
export const GENERATE_FIELDS = {
  name: 'fld_e80025a8-f7e7-4e49-a2fc-2d823f964424',
  input: 'fld_4960b781-0b6e-4ade-aed7-fcf9fc685645',
  output: 'fld_e77503d3-a8bc-4a46-9dcb-23e3d664542d',
  runs: 'fld_1a3e823f-f78c-43c3-bf42-b4f320102cfa',
  run: 'fld_89ce2261-0f93-4bc2-82b6-3fde85638934',
  made: 'fld_c085d8a0-db1c-47fd-a6b3-76843bd20fde',
  taken: 'fld_26675417-67d9-4e03-ad04-0dab6eeb55b8',
  problem: 'fld_4a2a892d-5e0f-4a17-8acb-fc8ada188381',
  spent: 'fld_982bb9de-a437-4c7b-8ea7-4ebc6fcb1374',
  prompt: 'fld_13ede31a-5326-436a-9a74-99fb3041debf',
  width: 'fld_9faf592e-b53b-47ba-ab82-0870a0606b08',
  height: 'fld_9496c3fa-42ab-4b22-b877-0b72f934e49d',
  count: 'fld_e4551943-50ea-4f84-93aa-dba5bc10620d',
  references: 'fld_54dbb654-41fd-42f5-b924-82c094b27d7e',
  transparent: 'fld_011e4bc7-0cb3-4966-a162-c1def491276f',
  service: 'fld_12840960-c284-4a07-a94b-a76f4d9964dc',
} as const

/**
 * The field IDs of the type `Services`.
 */
export const SERVICES_FIELDS = {
  image: 'fld_aa5e174b-5774-45e2-863d-a9c68059fe86',
} as const

export const JUDGE_TYPE: Id = 'ct_440a41e8-820e-4572-aba3-57d334b9b0dd'

/**
 * The field IDs of the stage type `Judge`.
 */
export const JUDGE_FIELDS = {
  name: 'fld_75520324-025a-412a-963c-72a6f9e4667f',
  input: 'fld_ed888d72-81d9-4caa-a1d2-da3ddeceee0b',
  output: 'fld_4a5bc4c7-c66c-4ecf-a830-e4e58de23d27',
  runs: 'fld_289bb891-112b-420f-8217-43c5e221c0ab',
  run: 'fld_a2d4f92b-6140-43f9-b867-7c3f9a5d827c',
  made: 'fld_c73270e8-8daf-4a60-9d8c-6d5e691d2a10',
  taken: 'fld_7d5fe05c-625c-401e-9d9a-55b4c06a9a03',
  problem: 'fld_e08bd6bc-266c-4f24-b272-b03ad9beea2e',
  spent: 'fld_c77fae10-b68e-4ba5-8461-5926371590a7',
  samples: 'fld_84633240-2be5-4e73-b994-9a3ff1aa05da',
  model: 'fld_59ec823d-bf5f-41fe-b6ac-aaf6d99e41b6',
  checkModel: 'fld_99b344b8-ae1a-4dd4-8972-928f02605297',
} as const

export const SET_JUDGE_TYPE: Id = 'ct_5be6a211-7768-4ce8-aace-a0c9e8adc1bc'

/**
 * The field IDs of the stage type `Set judge`.
 */
export const SET_JUDGE_FIELDS = {
  name: 'fld_93cdceec-a778-4c04-b3b8-7c9c402f010a',
  input: 'fld_503c331e-eec1-4a6c-95ce-22b11edd1c6b',
  output: 'fld_579dc2f0-ad5d-4f8b-bc1a-65663c0f3743',
  runs: 'fld_cb932a5d-6ddc-446b-a45c-bcd1e5dda4af',
  run: 'fld_2eaedefd-46c2-414b-8368-808172c6a16c',
  made: 'fld_50c790fc-0434-4a78-b565-e0aef54d0271',
  taken: 'fld_7d77e2c9-bda9-4959-b4af-aa0ef4d3e96f',
  problem: 'fld_66b54af2-7ef9-406d-b161-25953022894a',
  spent: 'fld_563885bd-8738-493b-87a6-40104ca8d32c',
  set: 'fld_2898b08b-8285-47fb-9423-d20feaa4ee93',
  samples: 'fld_6deb8ee9-4465-419b-8b64-2df1907327e0',
  model: 'fld_ff5a33a2-d28f-4ebe-8e51-82a629523c39',
  checkModel: 'fld_054b3392-df28-43fb-bb02-3c137867bf2e',
} as const
