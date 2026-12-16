import { McpServer } from '@modelcontextprotocol/server'
import type { CallToolResult } from '@modelcontextprotocol/server'
import type { z } from 'zod'
import { guide } from './tools/guide.js'
import { addAsset, removeAsset, setAssetName } from './tools/assets.js'
import {
  addImageAsset,
  addStage,
  keepOutput,
  moveStage,
  readPipeline,
  removeStage,
  runStage,
  selectOutput,
  setReferences,
  setResult,
  setStage,
  stopStage,
} from './tools/pipeline.js'
import { addComponentType, addField, removeComponentType, removeField } from './tools/definitions.js'
import { addStageType, deriveStageType } from './tools/stage-types.js'
import {
  addComponent,
  addEntity,
  clearField,
  removeComponent,
  duplicateEntity,
  removeEntity,
  setEnabled,
  setEntityName,
  setField,
} from './tools/entities.js'
import {
  addAssetSchema,
  addPackageSchema,
  removePackageSchema,
  addComponentSchema,
  checkScriptSchema,
  checkViewSchema,
  addComponentTypeSchema,
  addEntitySchema,
  addFieldSchema,
  clearFieldSchema,
  guideSchema,
  keepPlayTestSchema,
  listPlayTestsSchema,
  playTestSchema,
  readPlayTestSchema,
  removePlayTestSchema,
  runPlayTestsSchema,
  putImageSchema,
  querySchema,
  listProjectFilesSchema,
  readGameSchema,
  readProjectFileSchema,
  replySchema,
  readScriptSchema,
  readViewSchema,
  removeAssetSchema,
  setAssetNameSchema,
  removeComponentSchema,
  removeComponentTypeSchema,
  duplicateEntitySchema,
  removeEntitySchema,
  removeFieldSchema,
  setEnabledSchema,
  setEntityNameSchema,
  setFieldSchema,
  writeScriptSchema,
  writeViewSchema,
  editScriptSchema,
  editViewSchema,
  removeScriptSchema,
  removeViewSchema,
  readInputMapSchema,
  checkInputMapSchema,
  writeInputMapSchema,
  readPipelineSchema,
  addImageAssetSchema,
  addStageSchema,
  addStageTypeSchema,
  deriveStageTypeSchema,
  stageArgsSchema,
  moveStageSchema,
  setStageSchema,
  runStageSchema,
  selectOutputSchema,
  listPipelineStatesSchema,
  restorePipelineStateSchema,
  removePicturesSchema,
  collectGarbageSchema,
  promotePictureSchema,
  setReferencesSchema,
  setResultSchema,
  stopStageSchema,
} from './tools/schemas.js'
import { checkScript, checkView } from './tools/check-code.js'
import { checkInputMap, readInputMap, writeInputMap } from './tools/input-map.js'
import { addPackage, removePackage } from './tools/packages.js'
import { putImage } from './tools/image-tool.js'
import {
  collectGarbage,
  listPipelineStates,
  promotePicture,
  removePictures,
  restorePipelineState,
} from './tools/pipeline-history.js'
import { keepPlayTest, listPlayTests, readPlayTest, removePlayTest, runPlayTests } from './tools/kept-play-tests.js'
import { playTest } from './tools/play-test.js'
import { removeScript, removeView } from './tools/remove-code.js'
import { query } from './tools/query.js'
import { readScript, readView } from './tools/read-code.js'
import { listProjectFiles, readProjectFile } from './tools/project-files.js'
import { readGame } from './tools/read-game.js'
import { reply } from './tools/reply.js'
import { timedChecker } from './check/timed.js'
import type { Tool, ToolContext, ToolResult } from './tools/types.js'
import { editScript, editView, writeScript, writeView } from './tools/write-code.js'

interface ToolDefinition<S extends z.ZodObject> {
  readonly name: string
  readonly description: string
  readonly schema: S
  readonly run: Tool<z.infer<S>>
  readonly readOnly?: boolean
  readonly destructive?: boolean
  readonly idempotent?: boolean
}

const defineTool = <S extends z.ZodObject>(definition: ToolDefinition<S>): ToolDefinition<S> => definition

const TOOLS = [
  defineTool({
    name: 'guide',
    description:
      'Reads the guide of Wishem. With no topic, gives the list of topics. With a topic, gives the text of that topic.',
    schema: guideSchema,
    run: guide,
    readOnly: true,
  }),
  defineTool({
    name: 'query',
    description:
      'Reads the model of the workbench or of the product: the component types with their fields, scripts, and views, the entities, and the assets with their field values. Each asset has uses, the number of asset fields, items of asset-list fields, and candidates of image-list items that name it. Each value of a bytes field has bytes, the entry of the byte index or null. The argument componentType limits the result to one component type. The warnings name each component reference that is not valid.',
    schema: querySchema,
    run: query,
    readOnly: true,
  }),
  defineTool({
    name: 'readScript',
    description: 'Reads the code and the sidecar of a script of the workbench or of the product.',
    schema: readScriptSchema,
    run: readScript,
    readOnly: true,
  }),
  defineTool({
    name: 'readView',
    description: 'Reads the code and the sidecar of a view of the workbench or of the product.',
    schema: readViewSchema,
    run: readView,
    readOnly: true,
  }),
  defineTool({
    name: 'checkScript',
    description:
      'Checks the code of a script of the workbench or of the product, and writes nothing. Gives passes, the problems (at most 50, with the file, the line, and the code of TypeScript), the number of other problems, the warnings, the prop map, and the generated types. Give the argument sidecar for a script that has no sidecar file. Its optional secrets lists the secret names of the script; [] declares none, and no secrets keeps the names of the sidecar file.',
    schema: checkScriptSchema,
    run: checkScript,
    readOnly: true,
  }),
  defineTool({
    name: 'checkView',
    description:
      'Checks the code of a React view of the workbench or of the product, and writes nothing. Gives passes, the problems (at most 50, with the file, the line, and the code of TypeScript), the number of other problems, the warnings, the prop map, and the generated types. Give the argument sidecar for a view that has no sidecar file.',
    schema: checkViewSchema,
    run: checkView,
    readOnly: true,
  }),
  defineTool({
    name: 'writeScript',
    description:
      'Writes the code of a script of the workbench or of the product, after the same check as checkScript. The code must pass the check, or nothing is written. Gives seq, the files that changed, props, and the warnings, or unchanged when the state already has the code. Give the argument sidecar for a script that has no sidecar file. Its optional secrets lists the secret names of the script; [] removes them, and no secrets keeps them. A name is never a value. A write changes the code and the sidecar in one input, and a person can rewind it.',
    schema: writeScriptSchema,
    run: writeScript,
    idempotent: true,
  }),
  defineTool({
    name: 'writeView',
    description:
      'Writes the code of a React view of the workbench or of the product, after the same check as checkView. The code must pass the check, or nothing is written. Gives seq, the files that changed, props, the warnings, and for a view of the workbench the generated types, or unchanged when the state already has the code. Give the argument sidecar for a view that has no sidecar file. A write changes the code and the sidecar in one input, and a person can rewind it.',
    schema: writeViewSchema,
    run: writeView,
    idempotent: true,
  }),
  defineTool({
    name: 'editScript',
    description:
      'Changes parts of the code of a script of the workbench or of the product that the state has, then does what writeScript does with the new code. Each edit is { old, new }: old must occur exactly one time in the code, and the edits apply in order. Use it for a small change. Use writeScript for a new script or a large change. Takes sidecar, secrets, and wish as writeScript does.',
    schema: editScriptSchema,
    run: editScript,
  }),
  defineTool({
    name: 'editView',
    description:
      'Changes parts of the code of a React view of the workbench or of the product that the state has, then does what writeView does with the new code. Each edit is { old, new }: old must occur exactly one time in the code, and the edits apply in order. Use it for a small change. Use writeView for a new view or a large change.',
    schema: editViewSchema,
    run: editView,
  }),
  defineTool({
    name: 'removeScript',
    description:
      'Removes the code file and the sidecar of a script of the workbench or of the product, as one input of the wish. Refused when a file of the scripts folder imports it. Use it for a script that you wrote only for a try. The undo of the wish brings the files back.',
    schema: removeScriptSchema,
    run: removeScript,
    destructive: true,
  }),
  defineTool({
    name: 'removeView',
    description:
      'Removes the code file and the sidecar of a view of the workbench or of the product, as one input of the wish. Refused when a file of the views folder imports it. Use it for a view that you wrote only for a try. The undo of the wish brings the files back.',
    schema: removeViewSchema,
    run: removeView,
    destructive: true,
  }),
  defineTool({
    name: 'readInputMap',
    description:
      'Reads an input map of the product: the text of views/<name>.input.json and its parsed value. An input map says which keys of the player give which values of a custom event.',
    schema: readInputMapSchema,
    run: readInputMap,
    readOnly: true,
  }),
  defineTool({
    name: 'checkInputMap',
    description:
      'Checks an input map of the product, and writes nothing. Gives passes and the problems, each with a message and a path. The component type must have a script with a handler for the event.',
    schema: checkInputMapSchema,
    run: checkInputMap,
    readOnly: true,
  }),
  defineTool({
    name: 'writeInputMap',
    description:
      'Writes an input map of the product, after the same check as checkInputMap. The map must pass the check, or nothing is written. Gives seq, or unchanged when the state already has the text. Write the script with the handler first. A component type has at most one input map.',
    schema: writeInputMapSchema,
    run: writeInputMap,
    idempotent: true,
  }),
  defineTool({
    name: 'addComponentType',
    description:
      'Adds a component type with its fields to the workbench or to the product. A field of the type image-list holds a list of items: { image, candidate?, notes }. A field of the type asset or asset-list can have requires: the ID of a component type that each asset must have. A field of the type component or component-list can have requires. A value of a component-list field is a list of component IDs. A name of requires matches the label of a field, or else the prop name of a label: tileSize matches Tile size. Gives the ID of the type and the ID of each field.',
    schema: addComponentTypeSchema,
    run: addComponentType,
  }),
  defineTool({
    name: 'addStageType',
    description:
      'Adds a stage type to the workbench: a component type with the standard fields of a stage of an image pipeline, then the settings. Gives the ID of the type, the field IDs by label, and sidecar: give it to writeScript as the argument sidecar, with the script of the stage type, made with stage(). A stage type costs money when its sidecar of writeScript also has secrets.',
    schema: addStageTypeSchema,
    run: addStageType,
  }),
  defineTool({
    name: 'deriveStageType',
    description:
      'Makes a stage type of the project from a stage type that comes with Wishem: it copies the component type, the script, and the view under new IDs and the new label. Gives componentType, and the names of the new script and view. Change the copy with editScript and editView. A stage type that comes with Wishem cannot be changed. Pipeline is not a stage type.',
    schema: deriveStageTypeSchema,
    run: deriveStageType,
  }),
  defineTool({
    name: 'removeComponentType',
    description:
      'Removes a component type that no component has. Gives a warning for each script and view that names it. Refuses a stage type that a pipeline uses, and names the files of the assets.',
    schema: removeComponentTypeSchema,
    run: removeComponentType,
    destructive: true,
  }),
  defineTool({
    name: 'addField',
    description:
      'Adds a field to a component type. A field of the type image-list holds a list of items: { image, candidate?, notes }. A field of the type asset or asset-list can have requires: the ID of a component type that each asset must have. A field of the type component or component-list can have requires: a list of the fields that each target component must have. A value of a component-list field is a list of component IDs. A name of requires matches the label of a field, or else the prop name of a label: tileSize matches Tile size. Gives the ID of the field.',
    schema: addFieldSchema,
    run: addField,
  }),
  defineTool({
    name: 'removeField',
    description:
      'Removes a field and its values from a component type. Gives a warning for each script and view that uses it.',
    schema: removeFieldSchema,
    run: removeField,
    destructive: true,
  }),
  defineTool({
    name: 'addEntity',
    description: 'Adds an entity, with its components. Gives the ID of the entity and the ID of each component.',
    schema: addEntitySchema,
    run: addEntity,
  }),
  defineTool({
    name: 'removeEntity',
    description: 'Removes an entity with its components.',
    schema: removeEntitySchema,
    run: removeEntity,
    destructive: true,
  }),
  defineTool({
    name: 'duplicateEntity',
    description:
      'Adds a copy of an entity directly after it, with new IDs. A component field that names a component of the same entity names the copy. Gives the ID of the copy and the ID of each new component.',
    schema: duplicateEntitySchema,
    run: duplicateEntity,
  }),
  defineTool({
    name: 'addComponent',
    description:
      'Adds a component of a component type to an entity or to an asset. Give exactly one of entity and asset. Gives the ID of the component.',
    schema: addComponentSchema,
    run: addComponent,
  }),
  defineTool({
    name: 'removeComponent',
    description: 'Removes a component of an entity or of an asset.',
    schema: removeComponentSchema,
    run: removeComponent,
    destructive: true,
  }),
  defineTool({
    name: 'setField',
    description: 'Sets the value of a field of a component of an entity or of an asset.',
    schema: setFieldSchema,
    run: setField,
    idempotent: true,
  }),
  defineTool({
    name: 'clearField',
    description: 'Removes the value of a field of a component of an entity or of an asset.',
    schema: clearFieldSchema,
    run: clearField,
    idempotent: true,
  }),
  defineTool({
    name: 'setEnabled',
    description:
      'Enables or disables an entity (ID "e_"), an asset (ID "a_"), or a component (ID "c_") of an entity or of an asset.',
    schema: setEnabledSchema,
    run: setEnabled,
    idempotent: true,
  }),
  defineTool({
    name: 'setEntityName',
    description: 'Gives a name to an entity, or clears the name with an empty name.',
    schema: setEntityNameSchema,
    run: setEntityName,
    idempotent: true,
  }),
  defineTool({
    name: 'putImage',
    description:
      'Keeps an image in the byte storage of the workbench or of the product, and gives its hash. Give exactly one of pixels (a palette and rows of characters; gives a PNG; use it for a sprite) and svg (SVG text; only a React view draws it). The tool changes no model. Use the hash in a field of the type bytes, for example with setField. With the target workbench, the bytes also go into the byte storage of the product, so a workbench script can write the hash into a product asset.',
    schema: putImageSchema,
    run: putImage,
    idempotent: true,
  }),
  defineTool({
    name: 'addAsset',
    description: 'Adds an asset, with its components. Gives the ID of the asset and the ID of each component.',
    schema: addAssetSchema,
    run: addAsset,
  }),
  defineTool({
    name: 'setAssetName',
    description:
      'Sets the name of an asset. The name goes in the Name field of the asset. When the asset has no Name field, the tool adds a Name component. An empty name clears the name.',
    schema: setAssetNameSchema,
    run: setAssetName,
  }),
  defineTool({
    name: 'removeAsset',
    description:
      'Removes an asset with its components. The store refuses it while a field of an entity, an item of a list, or the candidate of an item of an image-list field names it. With clear: true, it clears each use of the asset, then removes the asset, in one change.',
    schema: removeAssetSchema,
    run: removeAsset,
    destructive: true,
  }),
  defineTool({
    name: 'readPipeline',
    description:
      'Reads the image pipeline of an image asset of the product: the stages in their order, with their settings by name, their status, and their pictures with a label, a hash, a size, and notes, and the result. With no asset, gives one line for each image asset. With wait, waits until the pipeline is settled. Changes nothing.',
    schema: readPipelineSchema,
    run: readPipeline,
    readOnly: true,
  }),
  defineTool({
    name: 'addImageAsset',
    description:
      'Adds an image asset to the product, with its pipeline. source "file" takes the hash of a picture, for example from putImage. source "empty" makes an asset with no picture yet. width and height set the size of the result. Gives the ID of the asset and of the pipeline entity.',
    schema: addImageAssetSchema,
    run: addImageAsset,
  }),
  defineTool({
    name: 'setResult',
    description:
      'Sets the result of the pipeline of an image asset: width and height in pixels, the blank color, and pick, the input picture that the result gives. The result crops or pads the picture to the size, and scales nothing. null clears a value.',
    schema: setResultSchema,
    run: setResult,
    idempotent: true,
  }),
  defineTool({
    name: 'addStage',
    description:
      'Adds a stage of a stage type to the pipeline of an image asset, at the end or at position. Gives the component ID of the stage.',
    schema: addStageSchema,
    run: addStage,
  }),
  defineTool({
    name: 'removeStage',
    description: 'Removes a stage of the pipeline of an image asset.',
    schema: stageArgsSchema,
    run: removeStage,
    destructive: true,
  }),
  defineTool({
    name: 'moveStage',
    description: 'Moves a stage of the pipeline of an image asset.',
    schema: moveStageSchema,
    run: moveStage,
  }),
  defineTool({
    name: 'setStage',
    description:
      'Changes a stage of the pipeline of an image asset: its settings by name (null clears a setting), its name, or enabled.',
    schema: setStageSchema,
    run: setStage,
    idempotent: true,
  }),
  defineTool({
    name: 'runStage',
    description:
      'Runs a stage of the pipeline of an image asset, or with no stage its result. With wait (the default), gives the pipeline when it is settled or a task of it failed. Refused while the task works.',
    schema: runStageSchema,
    run: runStage,
  }),
  defineTool({
    name: 'stopStage',
    description: 'Stops the task of a stage of the pipeline of an image asset, or with no stage that of its result.',
    schema: stopStageSchema,
    run: stopStage,
  }),
  defineTool({
    name: 'selectOutput',
    description:
      'Selects the output of a stage from the pictures of its runs, by label (for example "Paint 1.1") or by hash. Starts no run.',
    schema: selectOutputSchema,
    run: selectOutput,
    idempotent: true,
  }),
  defineTool({
    name: 'keepOutput',
    description:
      'Keeps the output of a stage that is out of date: the stage is current with no run, so it costs no money. Use it only when the wish asks to keep the output.',
    schema: stageArgsSchema,
    run: keepOutput,
  }),
  defineTool({
    name: 'setReferences',
    description:
      'Sets the reference pictures of a stage of the pipeline of an image asset. Each reference has a name and one of: asset (follows the result of that image asset, or with stage that stage of its pipeline), picture (a label or a hash of a picture of this pipeline, which stays fixed), or keep (the name of a reference of the setting now, which stays as it is, with this name). The list replaces the references of the setting, so give keep for each reference that you do not add or remove. Starts no run of a stage that costs money. Refuses a loop of references.',
    schema: setReferencesSchema,
    run: setReferences,
    idempotent: true,
  }),
  defineTool({
    name: 'listPipelineStates',
    description:
      'Lists the earlier states of the pipeline of an image asset, newest first. Each state has a key, the time, current, the active picture, missing (the bytes are gone), and changes (what differs from the state before). It changes nothing.',
    schema: listPipelineStatesSchema,
    run: listPipelineStates,
    readOnly: true,
  }),
  defineTool({
    name: 'restorePipelineState',
    description:
      'Gives the pipeline of an image asset back its stages, settings, size, and picture of an earlier state. Give the key from listPipelineStates. It starts no run. Refuses the state now and a state with missing bytes. The undo of the wish brings the pipeline back.',
    schema: restorePipelineStateSchema,
    run: restorePipelineState,
  }),
  defineTool({
    name: 'removePictures',
    description:
      'Removes pictures from the runs of a stage, by label or by hash. Refuses a picture of the output and a picture that a reference holds. Refuses a picked picture and a picture of an earlier state, unless force is true. The undo of the wish brings them back.',
    schema: removePicturesSchema,
    run: removePictures,
    destructive: true,
  }),
  defineTool({
    name: 'collectGarbage',
    description:
      'Finds the pictures that nothing needs, of one image asset or of each one. With no confirm, it gives the count and the labels and changes nothing. With confirm true, it removes them. Use confirm only when the wish asks for the removal. The undo of the wish brings them back.',
    schema: collectGarbageSchema,
    run: collectGarbage,
    destructive: true,
  }),
  defineTool({
    name: 'promotePicture',
    description:
      'Makes a new image asset of a picture of the runs of a stage, by label or by hash. The new asset gets a pipeline with the stage File.',
    schema: promotePictureSchema,
    run: promotePicture,
  }),
  defineTool({
    name: 'addPackage',
    description:
      'Adds an npm package to the product or to the workbench, after the designer allows it. Give name, range, and side. Shows a request to the designer with the version, the size, and the install script, and waits for the answer. A call ends after about 4 minutes. When the result has pending, call addPackage again with the same input to keep waiting. Gives the installed version, the entry points with the types file of each, and the text of the first types file. No install script runs.',
    schema: addPackageSchema,
    run: addPackage,
  }),
  defineTool({
    name: 'removePackage',
    description:
      'Removes an npm package from the product or from the workbench. Give name and side. Needs no approval. Waits for the install. Gives a warning for each script that imports the package.',
    schema: removePackageSchema,
    run: removePackage,
    destructive: true,
  }),
  defineTool({
    name: 'playTest',
    description:
      'Runs the product in a new construct with no clock, from the authored model, and changes nothing in the project. Each step is set, send, or advance. The step send takes values, which the handler reads as context.event.values. Gives the values of the components of read after the start and after each advance, each fault, each task that a step started (a play-test runs no task), and stopped when the run ended early.',
    schema: playTestSchema,
    run: playTest,
    readOnly: true,
  }),
  defineTool({
    name: 'keepPlayTest',
    description:
      'Runs a play-test of the product (steps, as in playTest) and keeps it as a file of the product when each expected value is right. Give name, rule, steps, and expect: the value of a field (by component ID and field ID) after an advance step. Gives name, path, and replaced. When the run fails, keeps nothing and gives each failure. The undo of the wish removes the file. Has no argument target: a kept play-test is always of the product.',
    schema: keepPlayTestSchema,
    run: keepPlayTest,
  }),
  defineTool({
    name: 'listPlayTests',
    description:
      'Lists the kept play-tests of the product with the name and the rule of each, in the order of the names. A file that is not correct gives a problem.',
    schema: listPlayTestsSchema,
    run: listPlayTests,
    readOnly: true,
  }),
  defineTool({
    name: 'readPlayTest',
    description: 'Reads a kept play-test of the product: the rule, the steps, and the expected values. Give name.',
    schema: readPlayTestSchema,
    run: readPlayTest,
    readOnly: true,
  }),
  defineTool({
    name: 'removePlayTest',
    description: 'Removes a kept play-test of the product. Give name. The undo of the wish brings the file back.',
    schema: removePlayTestSchema,
    run: removePlayTest,
    destructive: true,
  }),
  defineTool({
    name: 'runPlayTests',
    description:
      'Runs the kept play-tests of the product, one after the other, in the order of the names, each in a new construct with no clock, and changes nothing in the project. Give names to run only some. Gives one result for each: name, pass, and failures. A name that is not kept, and a file that is not correct, give pass false. One call ends after about 240 seconds: it starts no new play-test after that time. The result has notRun, the names that the call did not run. When notRun is not empty, call again with names set to notRun.',
    schema: runPlayTestsSchema,
    run: runPlayTests,
    readOnly: true,
  }),
  defineTool({
    name: 'readGame',
    description:
      'Reads the game that the designer plays now, and changes nothing. Gives the time, the values of the components of read, the held fault or null, and waiting: each script that waits for a missing field. Gives an error when the game does not run.',
    schema: readGameSchema,
    run: readGame,
    readOnly: true,
  }),
  defineTool({
    name: 'listProjectFiles',
    description:
      'Lists the files and folders of the project folder, or of one folder of it, at each depth, with the size of each file. Leaves out the files that can hold a secret, the files that git ignores, and each link out of the project. Gives at most 1000 entries. Changes nothing.',
    schema: listProjectFilesSchema,
    run: listProjectFiles,
    readOnly: true,
  }),
  defineTool({
    name: 'readProjectFile',
    description:
      'Reads the current text of one text file of the project folder, from the disk. Gives an error for a file that can hold a secret, that git ignores, that is a link out of the project, that is not UTF-8 text, or that has more than 262144 bytes. Changes nothing.',
    schema: readProjectFileSchema,
    run: readProjectFile,
    readOnly: true,
  }),
  defineTool({
    name: 'reply',
    description:
      'Gives the answer to the designer: the reply text, each change with its target, and each assumption. Call it after your last change. Give one change for each target that the wish changed. A change after the call removes the answer, so call it again. Changes nothing in the project. When the result holds `fault`, a script is stopped: correct the script if the wish caused it, call `reply` again, and name the fault and the button Resume in the text.',
    schema: replySchema,
    run: reply,
    readOnly: true,
  }),
] as const

export const TOOL_NAMES: readonly string[] = TOOLS.map((tool) => tool.name)

const toCallToolResult = (result: ToolResult): CallToolResult => {
  if (result.ok) {
    return {
      content: [{ type: 'text', text: result.text ?? JSON.stringify(result.value) }],
      structuredContent: { ...result.value },
    }
  }
  return {
    content: [{ type: 'text', text: result.text }],
    ...(result.value === undefined ? {} : { structuredContent: { ...result.value } }),
    isError: true,
  }
}

const register = (server: McpServer, context: ToolContext, tool: ToolDefinition<z.ZodObject>) => {
  server.registerTool(
    tool.name,
    {
      description: tool.description,
      inputSchema: tool.schema,
      annotations:
        tool.readOnly === true ? { readOnlyHint: true }
        : tool.destructive === true ? { destructiveHint: true }
        : { destructiveHint: false, ...(tool.idempotent === true ? { idempotentHint: true } : {}) },
    },
    async (args) => {
      const start = performance.now()
      let checkMs = 0
      const timed: ToolContext = {
        ...context,
        checker: timedChecker(context.checker, (ms) => {
          checkMs += ms
        }),
      }
      let result: ToolResult | undefined
      try {
        result = await tool.run(timed, args)
        return toCallToolResult(result)
      } finally {
        context.onCall?.({ tool: tool.name, start, ms: performance.now() - start, checkMs, ok: result?.ok === true })
      }
    },
  )
}

/**
 * Registers each tool function on a new `McpServer`, with the context of one wish session.
 */
export const createMcpServer = (context: ToolContext): McpServer => {
  const server = new McpServer({ name: 'wishem-tools', version: '0.0.0' })
  for (const tool of TOOLS) {
    register(server, context, tool)
  }
  return server
}
