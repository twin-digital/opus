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

export const SET_PALETTE_CHECK_TYPE: Id = 'ct_10e62c9b-4f9d-43ab-b387-056026d5a2ed'
export const PAIR_CHECK_TYPE: Id = 'ct_f654b127-f3c7-45ab-963d-4e8f66656616'
export const SERIES_CHECK_TYPE: Id = 'ct_ce78f230-554f-4bb1-b675-bd07e27090bb'

/**
 * The field IDs of the stage type `Set palette check`.
 */
export const SET_PALETTE_CHECK_FIELDS = {
  name: 'fld_66f3b250-f940-4287-8fd4-ced5e4a14e33',
  input: 'fld_3cbac797-4dbc-4b4a-8973-d0769804c85b',
  output: 'fld_5fbf73b9-6dda-4cd9-9ade-59ec2538fc9d',
  runs: 'fld_566395bc-646c-4d4d-b1c5-41056299f4c9',
  run: 'fld_59889784-f78a-4f6f-a8ff-a47aafcd3654',
  made: 'fld_a11f0fd2-b410-4190-ad72-1983e42b2e38',
  taken: 'fld_9281d4ab-30bf-462a-9c48-9303c20d5570',
  problem: 'fld_37a13574-ea19-4ba5-8ec3-bd07decf4787',
  spent: 'fld_7a9cb275-af42-49fa-bf7b-b8c8ad0383b2',
  set: 'fld_624e77bd-b4d7-431c-a351-8e7853f59393',
  colours: 'fld_6b507b25-0ef2-401b-bc1f-aeb9dafe5ae4',
  result: 'fld_6f71c56e-7d69-4605-89ed-95342380ceec',
} as const

/**
 * The field IDs of the stage type `Pair check`.
 */
export const PAIR_CHECK_FIELDS = {
  name: 'fld_20c8706a-d144-4da8-bcae-ea4c31653482',
  input: 'fld_4f2c1874-68a3-4dab-b885-ed9c405fd29e',
  output: 'fld_925c1867-256d-4f0c-860d-5ccebb443f8b',
  runs: 'fld_c8a4f846-82b6-47bc-a248-ed1f4c421205',
  run: 'fld_33f5c98a-1091-485b-b691-55f054d098f2',
  made: 'fld_47eb7b2c-0711-4453-8838-ee5e19cc6bbb',
  taken: 'fld_4d98e3d7-e8c8-4342-98f2-003c7f2e82fd',
  problem: 'fld_ee9d5648-db58-43e6-b29c-30d50be21683',
  spent: 'fld_9e449359-4a73-4a9e-8211-08a8a54cdb16',
  set: 'fld_b7cddea6-da82-488a-b816-d476ca1eeb76',
  differ: 'fld_6a3f4cf4-5d9a-4f10-9183-288ee5ae630b',
  result: 'fld_2be0a02a-d4dd-41a4-9d34-b113e51f7191',
} as const

/**
 * The field IDs of the stage type `Series check`.
 */
export const SERIES_CHECK_FIELDS = {
  name: 'fld_76bdc576-25ba-4246-8475-5371dedc724f',
  input: 'fld_fca99b75-c002-422d-97ba-a4aafc2cbeb4',
  output: 'fld_791c54e5-0b0f-4299-9ee1-a72f3717d3ad',
  runs: 'fld_60e3c110-7b4f-468b-8faf-7ff0d5674e9f',
  run: 'fld_bf0bb23c-37f3-4b50-aba3-c5e4010ee726',
  made: 'fld_a7320b8c-bc27-420b-bd7f-011c2bcdf897',
  taken: 'fld_e2d514c9-9894-4bc4-8d9c-02b83ca7ae27',
  problem: 'fld_124edf2a-b9ea-4c8c-8921-0331a77831a1',
  spent: 'fld_1607e6b3-b087-41b1-b23a-f7552f2945e7',
  set: 'fld_4fa95f53-582e-488e-98dc-c718e953ddf8',
  keep2Min: 'fld_1e70f695-592f-43b5-b98b-53f8d44d34aa',
  keep2Max: 'fld_f811085f-4912-4d22-b40f-727b13477fef',
  keep3Min: 'fld_57adcac1-53e9-4fb3-a861-64d3fbef562f',
  keep3Max: 'fld_810d2d9d-01ca-4de2-b801-ab6445d0b9df',
  result: 'fld_97319c70-a05d-482a-8295-8eefeb7ae27a',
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
