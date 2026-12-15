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

export const SIZE_CHECK_TYPE: Id = 'ct_f24c532e-7f6a-4aba-a143-86f416a3b07e'
export const ALPHA_CHECK_TYPE: Id = 'ct_c0cf2ddc-d02b-421e-9c19-b928c07d4877'
export const PALETTE_CHECK_TYPE: Id = 'ct_68543b28-c48e-402b-8707-0c1bdbe3c83f'
export const MARGIN_CHECK_TYPE: Id = 'ct_c7cb2188-c40b-462c-9507-c92c0a3c166d'
export const BODY_CHECK_TYPE: Id = 'ct_b083738a-65e1-4a06-ba9b-e8466c1aa6a9'

/**
 * The field IDs of the stage type `Size check`.
 */
export const SIZE_CHECK_FIELDS = {
  name: 'fld_03b28a20-edaf-44c0-a0c4-5c07cf1b4b74',
  input: 'fld_d5463bcb-d78d-4e1b-9426-6c28988dbc5f',
  output: 'fld_e6e25f3d-785e-437a-abe8-9754a003346f',
  runs: 'fld_3e94e1f3-f344-416a-aa21-f953e3bf5c9d',
  run: 'fld_15c87a7a-f229-4a6b-bdf5-04b230325de6',
  made: 'fld_3aa445b4-3ad9-4607-b2fe-229c55863950',
  taken: 'fld_45c36d8d-22b1-4335-bbd9-f7888ad0f83c',
  problem: 'fld_68725436-3506-4e60-a89c-7958bb14fea0',
  spent: 'fld_7e589da1-55e8-4d33-b145-f2c95cd9f456',
  width: 'fld_6db47eb6-fc08-4225-8372-849aa9a0b8bd',
  height: 'fld_8dc2dc65-0b62-4e20-96a5-98cefbd63959',
  result: 'fld_5065eff1-06e0-464f-ab75-c93fb9d0671e',
} as const

/**
 * The field IDs of the stage type `Alpha check`.
 */
export const ALPHA_CHECK_FIELDS = {
  name: 'fld_4bdc744a-1666-4324-9ea8-e7b1500f2add',
  input: 'fld_85ee2e22-e78e-4ece-9ed3-b6f45fd9d9b5',
  output: 'fld_6f93a9fc-7b45-463e-b219-cc8bab415629',
  runs: 'fld_5a6e6923-5d98-4160-ab5d-a5cc02367172',
  run: 'fld_76e81c70-8d7f-419d-afec-8eb2fa5ccf87',
  made: 'fld_3c88415c-6737-49ff-aa17-b03fd5011f7a',
  taken: 'fld_b34bba19-ee1e-4a32-a955-e5a5da548035',
  problem: 'fld_9b8b5077-172f-4ecc-9886-2ffe049bb42e',
  spent: 'fld_2528bbc0-9bf6-484a-bc48-d11d841ee596',
  opaque: 'fld_3e111abc-b9cb-4bb2-ae8c-db4dfc3d46fa',
  result: 'fld_a6112c25-e307-482f-bd82-51ac545c9095',
} as const

/**
 * The field IDs of the stage type `Palette check`.
 */
export const PALETTE_CHECK_FIELDS = {
  name: 'fld_c8c288df-2629-4bbf-ace9-c87976cddda8',
  input: 'fld_7635bb4c-708d-4693-b9c7-aa974c074f0f',
  output: 'fld_ce7a5883-fc26-4fd6-aef0-611b8afaa7b6',
  runs: 'fld_cc8219b8-5905-4322-b069-ac6feb79cb7d',
  run: 'fld_7366c911-cf9c-4f0e-a044-cf30f7fdf33f',
  made: 'fld_c07dca1b-bac7-4421-b65a-28e738bc6b5f',
  taken: 'fld_beba24cd-4d8e-4bc1-9797-da893de87d58',
  problem: 'fld_9da8241f-e767-4389-a1a7-852d319deff1',
  spent: 'fld_c629e77a-7229-476c-8504-a210c038711b',
  colours: 'fld_a58d69f2-fec4-4a8d-bfdd-021f0e58556d',
  result: 'fld_9c1dcf50-d4e9-48b6-9b74-0902fdbde1e8',
} as const

/**
 * The field IDs of the stage type `Margin check`.
 */
export const MARGIN_CHECK_FIELDS = {
  name: 'fld_f766a257-a876-447a-ac87-66c46ffa1259',
  input: 'fld_6ce64162-e8cd-419b-88cc-ac07762c8685',
  output: 'fld_309d28f6-d16f-47b5-b77c-02939c737166',
  runs: 'fld_2e0d86cf-66d7-41d8-b14d-6ae1a1dfb704',
  run: 'fld_9f6cf154-df06-44c3-9e55-8e47e2ca3d04',
  made: 'fld_b85670fa-2377-4962-9530-fa14eb2e3be2',
  taken: 'fld_9e480b9b-24ff-4d32-8086-5e35412f6334',
  problem: 'fld_119190fb-c83c-4709-a397-6ad0dbe98504',
  spent: 'fld_115f449e-2611-4ad8-83ee-909b5cad96a0',
  margin: 'fld_d2b410bc-a757-4cb6-a0e5-2eccfe771b8c',
  min: 'fld_823250f0-e663-4da8-a777-6583f1edfc50',
  max: 'fld_8da15f6c-b188-494b-81ca-b7e0d0698002',
  result: 'fld_ba32a4df-1670-4cf4-948f-a4bdde676a9a',
} as const

/**
 * The field IDs of the stage type `Body check`.
 */
export const BODY_CHECK_FIELDS = {
  name: 'fld_75dfe0c3-fd50-48e5-9bc1-b54bc6463ade',
  input: 'fld_53ffad09-c812-4e1f-8bc5-887209e3a940',
  output: 'fld_07559193-1a79-4b6e-bff3-9ef23a964348',
  runs: 'fld_7b734cbe-81f3-41e3-bc70-40ea182ec212',
  run: 'fld_2893bc8a-88b4-4277-8da4-e53e4eb13b3f',
  made: 'fld_2d0f9c97-2192-4aaa-bd5d-1b5cccddb06c',
  taken: 'fld_b61d25f4-cc10-43ae-bf1b-a05aee41dd02',
  problem: 'fld_f2362386-b342-4b44-9e58-c0adc4fa41ef',
  spent: 'fld_15c3897c-4858-4640-b025-89ddbba665f9',
  share: 'fld_5952b1a6-4016-48e1-8320-f83f617d710a',
  result: 'fld_00cd5d44-d428-4a15-93e8-fccec7abdee8',
} as const
