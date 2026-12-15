import { isBytesHash, isMediaTypePattern } from './media-types.js'
import { FIELD_TYPES } from './model.js'
import { isPropName } from './prop-names.js'
import { describeComponentCycle, findComponentCycles } from './component-cycles.js'
import { describeRequirementItem, indexComponents, isFieldRequirementList, meetsRequirement } from './references.js'
import type { ReferenceScope } from './references.js'
import type {
  Asset,
  Component,
  ComponentOwner,
  ComponentTypeDefinition,
  Entity,
  FieldDefinition,
  FieldRequirement,
  FieldType,
  FieldValue,
  Id,
  ImageItem,
  Model,
  Problem,
  ValidationResult,
} from './model.js'

type Path = (string | number)[]

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'

const ID_PATTERNS = new Map<string, RegExp>()

const idPattern = (prefix: string): RegExp => {
  let pattern = ID_PATTERNS.get(prefix)
  if (pattern === undefined) {
    pattern = new RegExp(`^${prefix}_${UUID}$`)
    ID_PATTERNS.set(prefix, pattern)
  }
  return pattern
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const FIELD_TYPE_NAMES = FIELD_TYPES.map((type) => `"${type}"`).join(', ')

const isFieldType = (value: unknown): value is FieldType => FIELD_TYPES.includes(value as FieldType)

const describeValue = (value: unknown): string =>
  typeof value === 'string' ? `"${value}"`
  : typeof value === 'number' ? String(value)
  : JSON.stringify(value)

/**
 * A reference agrees when it is a string, and a reference list when it is a list. Their items are checked later.
 */
const agrees = (type: FieldType, value: unknown): boolean =>
  type === 'number' ? typeof value === 'number' && Number.isFinite(value)
  : type === 'boolean' ? typeof value === 'boolean'
  : type === 'reference-list' || type === 'asset-list' || type === 'image-list' || type === 'component-list' ?
    Array.isArray(value)
  : typeof value === 'string'

export interface ValidateOptions {
  /**
   * The other models that a `component` value and a `component-list` item can name, after the model itself. Default: none.
   */
  targets?: readonly Model[]
}

/**
 * Validates data of an unknown shape against the rules of the `wishem/core/model` specification.
 */
export const validateModel = (data: unknown, options: ValidateOptions = {}): ValidationResult => {
  const problems: Problem[] = []
  const warnings: Problem[] = []

  const error = (path: Path, message: string): void => {
    problems.push({ severity: 'error', message, path })
  }

  /**
   * Reports an ID that does not have the prefix of its kind or a lowercase UUID.
   */
  const checkId = (value: unknown, prefix: string, thing: string, path: Path): value is Id => {
    if (typeof value !== 'string') {
      error(path, `${thing} has an ID that is not a string`)
      return false
    }
    if (idPattern(prefix).test(value)) {
      return true
    }
    const otherPrefix = /^([a-z]+)_/.exec(value)?.[1]
    if (otherPrefix !== undefined && otherPrefix !== prefix && ['ct', 'fld', 'e', 'a', 'c'].includes(otherPrefix)) {
      error(
        path,
        `${thing} has the ID "${value}" with the prefix "${otherPrefix}_", but the prefix "${prefix}_" is necessary`,
      )
    } else {
      error(path, `${thing} has the ID "${value}", which is not "${prefix}_" and a UUID in lowercase`)
    }
    return false
  }

  /**
   * Reports a flag that is not a boolean. An omitted flag is `true`.
   */
  const checkEnabled = (value: unknown, thing: string, path: Path): boolean => {
    if (value === undefined) {
      return true
    }
    if (typeof value === 'boolean') {
      return value
    }
    error(path, `${thing} has \`enabled\` ${describeValue(value)}, which is not a boolean`)
    return true
  }

  const checkLabel = (value: unknown, thing: string, path: Path): value is string => {
    if (typeof value === 'string' && value.length > 0) {
      return true
    }
    error(path, `${thing} has a label that is not a string with one character or more`)
    return false
  }

  if (!isRecord(data)) {
    error([], 'The model is not an object')
    return { ok: false, problems }
  }

  const rawDefinitions = data.definitions
  const rawEntities = data.entities
  if (!Array.isArray(rawDefinitions)) {
    error(['definitions'], 'The model has no `definitions` list')
  }
  if (!Array.isArray(rawEntities)) {
    error(['entities'], 'The model has no `entities` list')
  }
  const rawAssets: unknown = data.assets === undefined ? [] : data.assets
  if (!Array.isArray(rawAssets)) {
    error(['assets'], 'The model has an `assets` key that is not a list')
  }
  if (!Array.isArray(rawDefinitions) || !Array.isArray(rawEntities) || !Array.isArray(rawAssets)) {
    return { ok: false, problems }
  }

  /**
   * Reads the `requires` list of a `component` or `component-list` field. Gives the list when it has no problem.
   */
  const readRequirements = (
    value: unknown,
    path: Path,
    thing: string,
    fieldType: FieldType,
  ): FieldRequirement[] | undefined => {
    if (!Array.isArray(value)) {
      error(path, `${thing} has the type "${fieldType}" and \`requires\` that is not a list`)
      return undefined
    }
    const before = problems.length
    const names = new Set<string>()
    const items: FieldRequirement[] = []
    value.forEach((item: unknown, index) => {
      const itemPath = [...path, index]
      if (!isRecord(item)) {
        error(itemPath, `${thing} has the item ${index} of \`requires\`, which is not an object`)
        return
      }
      const { name, type, accept } = item
      if (typeof name !== 'string' || !isPropName(name)) {
        error(
          [...itemPath, 'name'],
          `${thing} has the name ${describeValue(name)} at the index ${index} of \`requires\`, which is not a letter and then letters and digits`,
        )
      } else if (names.has(name)) {
        error([...itemPath, 'name'], `${thing} has the name "${name}" two times in \`requires\``)
      } else {
        names.add(name)
      }
      if (!isFieldType(type)) {
        error(
          [...itemPath, 'type'],
          `${thing} has the type ${describeValue(type)} at the index ${index} of \`requires\`, but the types are ${FIELD_TYPE_NAMES}`,
        )
      } else if (accept !== undefined && type !== 'bytes') {
        error(
          [...itemPath, 'accept'],
          `${thing} has \`accept\` at the index ${index} of \`requires\`, but only an item of the type "bytes" has it`,
        )
      } else if (accept !== undefined && !isMediaTypePattern(accept)) {
        error(
          [...itemPath, 'accept'],
          `${thing} has the media type ${describeValue(accept)} at the index ${index} of \`requires\`, which is not "<type>/<subtype>", "<type>/*", or "*/*" in lowercase`,
        )
      }
      if (problems.length === before && typeof name === 'string' && isFieldType(type)) {
        items.push(accept === undefined ? { name, type } : { name, type, accept: accept as string })
      }
    })
    return problems.length === before ? items : undefined
  }

  const assetUses: { id: string; path: Path; thing: string; requires?: Id }[] = []

  /**
   * Reads a list of distinct IDs with the prefix, and gives each correct item to `use`. Gives a copy of the list, or
   * `undefined` when it has a problem.
   */
  const readIdList = (
    value: readonly unknown[],
    prefix: 'e' | 'a' | 'c',
    fieldPath: Path,
    valueThing: string,
    use: (id: Id, path: Path, thing: string) => void,
  ): Id[] | undefined => {
    const seen = new Set<string>()
    const before = problems.length
    value.forEach((item, itemIndex) => {
      const itemPath = [...fieldPath, itemIndex]
      const itemThing = `${valueThing} has an item at the index ${itemIndex} that`
      if (!checkId(item, prefix, itemThing, itemPath)) {
        return
      }
      if (seen.has(item)) {
        error(itemPath, `${itemThing} repeats the ID "${item}" of an earlier item`)
      } else {
        seen.add(item)
        use(item, itemPath, itemThing)
      }
    })
    return problems.length === before ? [...(value as Id[])] : undefined
  }

  /**
   * Reads one item of an `image-list` value. Gives the copy of the item, or `undefined` when it has a problem.
   */
  const readImageItem = (item: unknown, index: number, fieldPath: Path, at: string): ImageItem | undefined => {
    const path = [...fieldPath, index]
    if (!isRecord(item)) {
      error(path, `${at} is not an object`)
      return undefined
    }
    const before = problems.length
    for (const key of Object.keys(item)) {
      if (key !== 'image' && key !== 'candidate' && key !== 'notes') {
        error(path, `${at} has the key "${key}", but an item has only "image", "candidate", and "notes"`)
      }
    }
    const { image, candidate, notes } = item
    if (!isBytesHash(image)) {
      error(
        [...path, 'image'],
        `${at} has the image ${image === undefined ? 'undefined' : describeValue(image)}, which is not "sha256-" and 64 hexadecimal digits in lowercase`,
      )
    }
    if (candidate !== undefined && checkId(candidate, 'a', `${at} has a candidate that`, [...path, 'candidate'])) {
      assetUses.push({ id: candidate, path: [...path, 'candidate'], thing: `${at} has a candidate that` })
    }
    const entries: [string, string | number | boolean][] = []
    if (!isRecord(notes)) {
      error([...path, 'notes'], `${at} has no "notes" object`)
    } else {
      for (const [name, note] of Object.entries(notes)) {
        if (name === '') {
          error([...path, 'notes', name], `${at} has a note with an empty name`)
        } else if (
          typeof note === 'string' ||
          typeof note === 'boolean' ||
          (typeof note === 'number' && Number.isFinite(note))
        ) {
          entries.push([name, note])
        } else {
          error(
            [...path, 'notes', name],
            `${at} has the note "${name}" with the value ${describeValue(note)}, but a note is a string, a number, or a boolean`,
          )
        }
      }
    }
    if (problems.length > before) {
      return undefined
    }
    return {
      image: image as string,
      ...(candidate === undefined ? {} : { candidate: candidate as Id }),
      notes: Object.fromEntries(entries),
    }
  }

  const definitions: ComponentTypeDefinition[] = []
  const typesById = new Map<Id, ComponentTypeDefinition>()
  const typeIdsByLabel = new Map<string, { id: Id; index: number }[]>()

  const requiresChecks: { value: unknown; path: Path; thing: string }[] = []

  rawDefinitions.forEach((raw: unknown, index) => {
    const path: Path = ['definitions', index]
    if (!isRecord(raw)) {
      error(path, `Definition ${index} is not an object`)
      return
    }
    const label = typeof raw.label === 'string' ? raw.label : ''
    const thing = label === '' ? `Component type ${index}` : `Component type "${label}"`
    const idOk = checkId(raw.id, 'ct', thing, [...path, 'id'])
    const labelOk = checkLabel(raw.label, thing, [...path, 'label'])
    if (idOk && typesById.has(raw.id as Id)) {
      error([...path, 'id'], `${thing} has the ID "${raw.id as string}", which another component type has`)
    }

    const fields: FieldDefinition[] = []
    const fieldIds = new Set<Id>()
    if (!Array.isArray(raw.fields)) {
      error([...path, 'fields'], `${thing} has no \`fields\` list`)
    } else {
      raw.fields.forEach((rawField: unknown, fieldIndex) => {
        const fieldPath: Path = [...path, 'fields', fieldIndex]
        if (!isRecord(rawField)) {
          error(fieldPath, `Field ${fieldIndex} of ${thing} is not an object`)
          return
        }
        const fieldName =
          typeof rawField.label === 'string' && rawField.label !== '' ? `"${rawField.label}"`
          : typeof rawField.id === 'string' ? rawField.id
          : String(fieldIndex)
        const fieldThing = `Field ${fieldName} of ${thing}`
        const fieldIdOk = checkId(rawField.id, 'fld', fieldThing, [...fieldPath, 'id'])
        const fieldLabelOk = checkLabel(rawField.label, fieldThing, [...fieldPath, 'label'])
        if (fieldIdOk) {
          if (fieldIds.has(rawField.id as Id)) {
            error(
              [...fieldPath, 'id'],
              `${fieldThing} has the ID "${rawField.id as string}", which another field of the component type has`,
            )
          }
          fieldIds.add(rawField.id as Id)
        }
        const typeOk = isFieldType(rawField.type)
        if (!typeOk) {
          error(
            [...fieldPath, 'type'],
            `${fieldThing} has the type ${describeValue(rawField.type)}, but the types are ${FIELD_TYPE_NAMES}`,
          )
        }
        const definition: FieldDefinition = {
          id: rawField.id as Id,
          label: rawField.label as string,
          type: rawField.type as FieldType,
        }
        if (typeOk) {
          if (rawField.type === 'bytes') {
            const accept = rawField.accept
            const acceptPath = [...fieldPath, 'accept']
            if (!Array.isArray(accept) || accept.length === 0) {
              error(acceptPath, `${fieldThing} has the type "bytes" and no \`accept\` list with one media type or more`)
            } else {
              const before = problems.length
              accept.forEach((item: unknown, itemIndex) => {
                if (!isMediaTypePattern(item)) {
                  error(
                    [...acceptPath, itemIndex],
                    `${fieldThing} has the media type ${describeValue(item)} in \`accept\`, which is not "<type>/<subtype>", "<type>/*", or "*/*" in lowercase`,
                  )
                }
              })
              if (problems.length === before) {
                definition.accept = [...(accept as string[])]
              }
            }
          } else if (rawField.accept !== undefined) {
            error([...fieldPath, 'accept'], `${fieldThing} has \`accept\`, but only a field of the type "bytes" has it`)
          }
          if (rawField.smooth !== undefined) {
            if (rawField.type !== 'number') {
              error(
                [...fieldPath, 'smooth'],
                `${fieldThing} has \`smooth\`, but only a field of the type "number" has it`,
              )
            } else if (typeof rawField.smooth !== 'boolean') {
              error(
                [...fieldPath, 'smooth'],
                `${fieldThing} has \`smooth\` ${describeValue(rawField.smooth)}, which is not true or false`,
              )
            } else if (rawField.smooth) {
              definition.smooth = true
            }
          }
          if (rawField.type === 'asset' || rawField.type === 'asset-list') {
            if (rawField.requires !== undefined) {
              requiresChecks.push({ value: rawField.requires, path: [...fieldPath, 'requires'], thing: fieldThing })
              if (typeof rawField.requires === 'string') {
                definition.requires = rawField.requires
              }
            }
          } else if (rawField.type === 'component' || rawField.type === 'component-list') {
            if (rawField.requires !== undefined) {
              const requires = readRequirements(
                rawField.requires,
                [...fieldPath, 'requires'],
                fieldThing,
                rawField.type,
              )
              if (requires !== undefined) {
                definition.requires = requires
              }
            }
          } else if (rawField.requires !== undefined) {
            error(
              [...fieldPath, 'requires'],
              `${fieldThing} has \`requires\`, but only a field of the type "asset", "asset-list", "component", or "component-list" has it`,
            )
          }
        }
        if (fieldIdOk && fieldLabelOk && typeOk) {
          fields.push(definition)
        }
      })
    }

    if (idOk && labelOk) {
      const id = raw.id as Id
      const type: ComponentTypeDefinition = { id, label: raw.label as string, fields }
      definitions.push(type)
      if (!typesById.has(id)) {
        typesById.set(id, type)
      }
      typeIdsByLabel.set(type.label, [...(typeIdsByLabel.get(type.label) ?? []), { id, index }])
    }
  })

  for (const { value, path, thing } of requiresChecks) {
    if (typeof value !== 'string' || !typesById.has(value)) {
      error(path, `${thing} requires the component type ${describeValue(value)}, which is not defined`)
    }
  }

  const fieldsById = new Map<Id, Map<Id, FieldDefinition>>()
  for (const type of typesById.values()) {
    const byId = new Map<Id, FieldDefinition>()
    for (const field of type.fields) {
      if (!byId.has(field.id)) {
        byId.set(field.id, field)
      }
    }
    fieldsById.set(type.id, byId)
  }

  const references: { id: string; path: Path; thing: string }[] = []
  const componentUses: { id: Id; owner: Id; path: Path; thing: string; field: FieldDefinition }[] = []
  const entityIds = new Set<Id>()
  const assetIds = new Set<Id>()
  const componentIds = new Set<Id>()

  /**
   * Reads the list of entities or the list of assets: both have the form of a component owner.
   */
  const readOwners = (
    rawOwners: unknown[],
    key: 'entities' | 'assets',
    kind: 'Entity' | 'Asset',
    prefix: 'e' | 'a',
    ownerIds: Set<Id>,
  ): ComponentOwner[] => {
    const owners: ComponentOwner[] = []
    rawOwners.forEach((raw: unknown, index) => {
      const path: Path = [key, index]
      if (!isRecord(raw)) {
        error(path, `${kind} ${index} is not an object`)
        return
      }
      const thing = typeof raw.id === 'string' ? `${kind} ${raw.id}` : `${kind} ${index}`
      const idOk = checkId(raw.id, prefix, thing, [...path, 'id'])
      if (idOk) {
        if (ownerIds.has(raw.id as Id)) {
          error(path, `${thing} has an ID that another ${kind.toLowerCase()} has`)
        }
        ownerIds.add(raw.id as Id)
      }
      const enabled = checkEnabled(raw.enabled, thing, [...path, 'enabled'])
      if (!Array.isArray(raw.components)) {
        error(
          [...path, 'components'],
          raw.components === undefined ?
            `${thing} has no \`components\` list`
          : `${thing} has no \`components\` list: \`components\` is not a list`,
        )
        return
      }

      const components: Component[] = []
      raw.components.forEach((rawComponent: unknown, componentIndex) => {
        const componentPath: Path = [...path, 'components', componentIndex]
        if (!isRecord(rawComponent)) {
          error(componentPath, `${thing} has component ${componentIndex} that is not an object`)
          return
        }
        const componentThing = `Component ${typeof rawComponent.id === 'string' ? rawComponent.id : componentIndex} of ${thing}`
        const componentIdOk = checkId(rawComponent.id, 'c', componentThing, [...componentPath, 'id'])
        if (componentIdOk) {
          if (componentIds.has(rawComponent.id as Id)) {
            error(
              [...componentPath, 'id'],
              `${componentThing} has the ID "${rawComponent.id as string}", which another component of the model has`,
            )
          }
          componentIds.add(rawComponent.id as Id)
        }
        const componentEnabled = checkEnabled(rawComponent.enabled, componentThing, [...componentPath, 'enabled'])
        const typeId = rawComponent.type
        const type = typeof typeId === 'string' ? typesById.get(typeId) : undefined
        if (type === undefined) {
          error(
            [...componentPath, 'type'],
            `${componentThing} has the type ${describeValue(typeId)}, which is not defined`,
          )
          return
        }
        if (!isRecord(rawComponent.fields)) {
          error([...componentPath, 'fields'], `${componentThing} has no \`fields\` record`)
          return
        }
        const fields: Record<Id, FieldValue> = {}
        for (const [fieldId, value] of Object.entries(rawComponent.fields)) {
          const fieldPath: Path = [...componentPath, 'fields', fieldId]
          const field = fieldsById.get(type.id)?.get(fieldId)
          if (field === undefined) {
            error(
              fieldPath,
              `${thing} has a component of the type "${type.label}" with the key ${fieldId}, which is not a field of the type`,
            )
          } else if (!agrees(field.type, value)) {
            error(
              fieldPath,
              `${thing} has the value ${describeValue(value)} for the field "${field.label}" of "${type.label}", but the type of the field is "${field.type}"`,
            )
          } else if (field.type === 'reference-list') {
            const items = readIdList(
              value as unknown[],
              'e',
              fieldPath,
              `${thing} has the field "${field.label}" of "${type.label}", which`,
              (id, path, itemThing) => {
                references.push({ id, path, thing: itemThing })
              },
            )
            if (items !== undefined) {
              fields[fieldId] = items
            }
          } else if (field.type === 'asset-list') {
            const requires = typeof field.requires === 'string' ? field.requires : undefined
            const items = readIdList(
              value as unknown[],
              'a',
              fieldPath,
              `${thing} has the field "${field.label}" of "${type.label}", which`,
              (id, path, itemThing) => {
                assetUses.push({ id, path, thing: itemThing, requires })
              },
            )
            if (items !== undefined) {
              fields[fieldId] = items
            }
          } else if (field.type === 'component-list') {
            const items = readIdList(
              value as unknown[],
              'c',
              fieldPath,
              `${thing} has the field "${field.label}" of "${type.label}", which`,
              (id, path, itemThing) => {
                componentUses.push({ id, owner: rawComponent.id as Id, path, thing: itemThing, field })
              },
            )
            if (items !== undefined) {
              fields[fieldId] = items
            }
          } else if (field.type === 'image-list') {
            const valueThing = `${thing} has the field "${field.label}" of "${type.label}", which`
            const before = problems.length
            const items = (value as unknown[]).map((item, itemIndex) =>
              readImageItem(item, itemIndex, fieldPath, `${valueThing} has an item at the index ${itemIndex} that`),
            )
            if (problems.length === before) {
              fields[fieldId] = items as ImageItem[]
            }
          } else if (field.type === 'bytes') {
            if (isBytesHash(value)) {
              fields[fieldId] = value
            } else {
              error(
                fieldPath,
                `${thing} has the value ${describeValue(value)} for the field "${field.label}" of "${type.label}", which is not "sha256-" and 64 hexadecimal digits in lowercase`,
              )
            }
          } else if (field.type === 'component') {
            const valueThing = `${thing} has the field "${field.label}" of "${type.label}", which`
            if (checkId(value, 'c', valueThing, fieldPath)) {
              fields[fieldId] = value
              componentUses.push({ id: value, owner: rawComponent.id as Id, path: fieldPath, thing: valueThing, field })
            }
          } else if (field.type === 'asset') {
            const valueThing = `${thing} has the field "${field.label}" of "${type.label}", which`
            if (checkId(value, 'a', valueThing, fieldPath)) {
              fields[fieldId] = value
              assetUses.push({
                id: value,
                path: fieldPath,
                thing: valueThing,
                requires: typeof field.requires === 'string' ? field.requires : undefined,
              })
            }
          } else {
            const valueThing = `${thing} has the field "${field.label}" of "${type.label}", which`
            if (field.type !== 'reference' || checkId(value, 'e', valueThing, fieldPath)) {
              fields[fieldId] = value as FieldValue
              if (field.type === 'reference') {
                references.push({ id: value as string, path: fieldPath, thing: valueThing })
              }
            }
          }
        }
        components.push({ id: rawComponent.id as Id, type: type.id, enabled: componentEnabled, fields })
      })
      if (idOk) {
        owners.push({ id: raw.id as Id, enabled, components })
      }
    })
    return owners
  }

  const entities: Entity[] = readOwners(rawEntities, 'entities', 'Entity', 'e', entityIds)
  const assets: Asset[] = readOwners(rawAssets, 'assets', 'Asset', 'a', assetIds)

  for (const { id, path, thing } of references) {
    if (!entityIds.has(id)) {
      error(path, `${thing} refers to the entity "${id}", and no entity has that ID`)
    }
  }

  const assetsById = new Map<Id, Asset>()
  for (const asset of assets) {
    if (!assetsById.has(asset.id)) {
      assetsById.set(asset.id, asset)
    }
  }

  for (const { id, path, thing, requires } of assetUses) {
    const asset = assetsById.get(id)
    if (asset === undefined) {
      if (!assetIds.has(id)) {
        error(path, `${thing} refers to the asset "${id}", and no asset has that ID`)
      }
    } else if (requires !== undefined && !asset.components.some((component) => component.type === requires)) {
      const label = typesById.get(requires)?.label ?? requires
      error(path, `${thing} refers to the asset "${id}", which has no component of the type "${label}"`)
    }
  }

  if (problems.length > 0) {
    return { ok: false, problems }
  }

  const model: Model = { definitions, entities, assets }
  const scope: ReferenceScope = [
    { store: '', model },
    ...(options.targets ?? []).map((target) => ({ store: '', model: target })),
  ]
  const componentIndex = indexComponents(scope)
  for (const { id, path, thing, field } of componentUses) {
    const target = componentIndex.get(id)
    if (target === undefined) {
      warnings.push({
        severity: 'warning',
        message: `${thing} refers to the component "${id}", and no component has that ID`,
        path,
      })
      continue
    }
    const result = meetsRequirement(target.definition, isFieldRequirementList(field.requires) ? field.requires : [])
    if (!result.ok) {
      warnings.push({
        severity: 'warning',
        message: `${thing} refers to the component "${id}" of the type "${target.definition.label}", which has no field ${describeRequirementItem(result.unmet)}`,
        path,
      })
    }
  }

  // A cycle does not follow a `component-list` value.
  const usesByOwner = new Map<Id, typeof componentUses>()
  for (const use of componentUses.filter((candidate) => candidate.field.type === 'component')) {
    const uses = usesByOwner.get(use.owner)
    if (uses === undefined) {
      usesByOwner.set(use.owner, [use])
    } else {
      uses.push(use)
    }
  }
  const nodes = [...indexComponents([{ store: '', model }]).keys()].map((id) => ({
    id,
    refs: (usesByOwner.get(id) ?? []).map((use) => use.id),
  }))
  for (const { start, via, ids } of findComponentCycles(nodes)) {
    const use = usesByOwner.get(start)?.find((candidate) => candidate.id === via)
    if (use !== undefined) {
      warnings.push({
        severity: 'warning',
        message: `${use.thing} refers to the component "${via}", and the component references make a cycle: ${describeComponentCycle(ids)}`,
        path: use.path,
      })
    }
  }

  for (const [label, ids] of typeIdsByLabel) {
    const [first, ...rest] = ids
    for (const other of rest) {
      warnings.push({
        severity: 'warning',
        message: `Component types ${first.id} and ${other.id} have the same label "${label}"`,
        path: ['definitions', other.index, 'label'],
      })
    }
  }

  return { ok: true, model, warnings }
}
