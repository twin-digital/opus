import { describe, expect, it } from 'vitest'
import * as assetFiles from './asset-files-part.js'
import * as byteIndex from './byte-index.js'
import * as code from './code.js'
import * as enabled from './enabled.js'
import { isEqual } from './equality.js'
import { ModelError } from './errors.js'
import * as api from './index.js'
import * as mediaTypes from './media-types.js'
import * as modelLoad from './model-load.js'
import * as names from './names.js'
import { FIELD_TYPES } from './model.js'
import * as problemThing from './problem-thing.js'
import * as problems from './problems.js'
import * as propNames from './prop-names.js'
import * as references from './references.js'
import * as secretName from './secret-name.js'
import * as store from './store.js'
import { validateModel } from './validate-model.js'

describe('the package exports', () => {
  it('gives ModelError, validateModel, createStore, storeInputs, and isEqual', () => {
    expect(api.ModelError).toBe(ModelError)
    expect(api.validateModel).toBe(validateModel)
    expect(api.createStore).toBe(store.createStore)
    expect(api.storeInputs).toBe(store.storeInputs)
    expect(api.isEqual).toBe(isEqual)
  })

  it('gives enabledComponents and assetComponent', () => {
    expect(api.enabledComponents).toBe(enabled.enabledComponents)
    expect(api.assetComponent).toBe(enabled.assetComponent)
  })

  it('gives the name rule', () => {
    expect(api.isNameField).toBe(names.isNameField)
    expect(api.nameFields).toBe(names.nameFields)
    expect(api.nameFieldOf).toBe(names.nameFieldOf)
    expect(api.nameOf).toBe(names.nameOf)
    expect(api.typeLabels).toBe(names.typeLabels)
    expect(api.entityNames).toBe(names.entityNames)
  })

  it('gives the helpers of the content hash and the media types', () => {
    expect(api.isBytesHash).toBe(mediaTypes.isBytesHash)
    expect(api.isMediaTypePattern).toBe(mediaTypes.isMediaTypePattern)
    expect(api.acceptsMediaType).toBe(mediaTypes.acceptsMediaType)
  })

  it('gives the byte index and its helpers', () => {
    expect(api.createByteIndex).toBe(byteIndex.createByteIndex)
    expect(api.byteIndexInputs).toBe(byteIndex.byteIndexInputs)
    expect(api.normalizeMediaType).toBe(byteIndex.normalizeMediaType)
    expect(api.bytesProblems).toBe(byteIndex.bytesProblems)
    expect(api.modelHashes).toBe(byteIndex.modelHashes)
  })

  it('gives the part of the asset files and its helpers', () => {
    expect(api.ASSET_FILES_ID).toBe(assetFiles.ASSET_FILES_ID)
    expect(api.PRODUCT_ASSET_FILES_ID).toBe(assetFiles.PRODUCT_ASSET_FILES_ID)
    expect(api.createAssetFilesPart).toBe(assetFiles.createAssetFilesPart)
    expect(api.assetFilesInputs).toBe(assetFiles.assetFilesInputs)
    expect(api.setAssetFilesType).toBe(assetFiles.setAssetFilesType)
    expect(api.assetFilesProblems).toBe(assetFiles.assetFilesProblems)
    expect(api.readAssetFilesPart).toBe(assetFiles.readAssetFilesPart)
  })

  it('gives the code part and its helpers', () => {
    expect(api.createCode).toBe(code.createCode)
    expect(api.codeInputs).toBe(code.codeInputs)
    expect(api.setFilesType).toBe(code.setFilesType)
    expect(api.isCodeFileName).toBe(code.isCodeFileName)
    expect(api.isCodePath).toBe(code.isCodePath)
    expect(api.CODE_LIMITS).toBe(code.CODE_LIMITS)
  })

  it('gives the problem list and its helpers', () => {
    expect(api.PROBLEMS_ID).toBe(problems.PROBLEMS_ID)
    expect(api.PROBLEMS_REPORTER_ID).toBe(problems.PROBLEMS_REPORTER_ID)
    expect(api.PROBLEM_LIMITS).toBe(problems.PROBLEM_LIMITS)
    expect(api.createProblems).toBe(problems.createProblems)
    expect(api.problemsInputs).toBe(problems.problemsInputs)
    expect(api.attachProblemList).toBe(problems.attachProblemList)
    expect(api.modelProblemThing).toBe(problemThing.modelProblemThing)
  })

  it('gives the load part and the held store', () => {
    expect(api.PRODUCT_LOAD_ID).toBe(modelLoad.PRODUCT_LOAD_ID)
    expect(api.PRODUCT_LOADER_ID).toBe(modelLoad.PRODUCT_LOADER_ID)
    expect(api.HELD_STORE_MESSAGE).toBe(modelLoad.HELD_STORE_MESSAGE)
    expect(api.createModelLoad).toBe(modelLoad.createModelLoad)
    expect(api.isModelLoaded).toBe(modelLoad.isModelLoaded)
    expect(api.holdStore).toBe(modelLoad.holdStore)
  })

  it('gives FIELD_TYPES with the eleven field types', () => {
    expect(api.FIELD_TYPES).toBe(FIELD_TYPES)
    expect(api.FIELD_TYPES).toEqual([
      'string',
      'number',
      'boolean',
      'reference',
      'reference-list',
      'bytes',
      'asset',
      'asset-list',
      'image-list',
      'component',
      'component-list',
    ])
  })

  it('gives the helpers of the prop names', () => {
    expect(api.fieldName).toBe(propNames.fieldName)
    expect(api.isPropName).toBe(propNames.isPropName)
    expect(api.propNames).toBe(propNames.propNames)
    expect(api.newPropMap).toBe(propNames.newPropMap)
    expect(api.mappedProps).toBe(propNames.mappedProps)
  })

  it('gives the rule of a secret name', () => {
    expect(api.SECRET_NAME_PATTERN).toBe(secretName.SECRET_NAME_PATTERN)
    expect(api.secretNameProblem).toBe(secretName.secretNameProblem)
  })

  it('gives isFieldRequirementList', () => {
    expect(api.isFieldRequirementList).toBe(references.isFieldRequirementList)
  })

  it('gives the lookup of the target of a component reference', () => {
    expect(api.coversMediaType).toBe(mediaTypes.coversMediaType)
    expect(api.meetsRequirement).toBe(references.meetsRequirement)
    expect(api.findComponent).toBe(references.findComponent)
    expect(api.checkComponentReference).toBe(references.checkComponentReference)
    expect(api.componentTargets).toBe(references.componentTargets)
    expect(api.describeRequirementItem).toBe(references.describeRequirementItem)
  })

  it('does not give createCore', () => {
    expect('createCore' in api).toBe(false)
  })

  it('gives the ModelError class that createStore throws', () => {
    let error: unknown
    try {
      api.createStore({ model: 7 })
    } catch (thrown) {
      error = thrown
    }
    expect(error).toBeInstanceOf(api.ModelError)
  })
})

describe('isEqual', () => {
  it('compares any two values', () => {
    expect(api.isEqual(['a', 'b'], ['a', 'b'])).toBe(true)
    expect(api.isEqual(['a', 'b'], ['b', 'a'])).toBe(false)
    expect(api.isEqual([], [])).toBe(true)
    expect(api.isEqual(3, '3')).toBe(false)
    expect(api.isEqual('x', 'x')).toBe(true)
    expect(api.isEqual(false, false)).toBe(true)
    expect(api.isEqual(false, 0)).toBe(false)
  })

  it('compares by canonical JSON', () => {
    const a = { definitions: [], entities: [] }
    expect(api.isEqual(a, { entities: [], definitions: [] })).toBe(true)
    expect(api.isEqual(a, { definitions: [], entities: [{ id: 'e_1', enabled: true, components: [] }] })).toBe(false)
  })

  it('ignores the order of keys in nested records and not the order of lists', () => {
    const component = (id: string, fields: Record<string, string>) => ({ id, type: 'ct_1', enabled: true, fields })
    const entity = (components: unknown[]) => ({ id: 'e_1', enabled: true, components })
    const one = entity([component('c_1', { a: 'x', b: 'y' }), component('c_2', {})])
    const two = entity([component('c_1', { b: 'y', a: 'x' }), component('c_2', {})])
    const swapped = entity([component('c_2', {}), component('c_1', { a: 'x', b: 'y' })])
    expect(api.isEqual({ definitions: [], entities: [one] }, { definitions: [], entities: [two] })).toBe(true)
    expect(api.isEqual({ definitions: [], entities: [one] }, { definitions: [], entities: [swapped] })).toBe(false)
    expect(
      api.isEqual({ definitions: [], entities: [one, entity([])] }, { definitions: [], entities: [entity([]), one] }),
    ).toBe(false)
  })

  it('tells null from an empty record', () => {
    expect(api.isEqual(null, {})).toBe(false)
    expect(api.isEqual([null], [{}])).toBe(false)
    expect(api.isEqual({ a: null }, { a: {} })).toBe(false)
  })

  it('tells a list from a record with the same keys', () => {
    expect(api.isEqual(['a'], { 0: 'a' })).toBe(false)
  })
})
