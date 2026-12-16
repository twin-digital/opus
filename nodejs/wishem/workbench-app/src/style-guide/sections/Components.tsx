import { Section } from '../Section.js'
import { SpecimenGroup } from '../SpecimenGroup.js'
import { AddImageSpecimens } from './components/AddImageSpecimens.js'
import { HistorySpecimens } from './components/HistorySpecimens.js'
import { AppBarAndZeroState } from './components/AppBarAndZeroState.js'
import { AssetSpecimens } from './components/AssetSpecimens.js'
import { Buttons } from './components/Buttons.js'
import { CodeEditorSpecimens } from './components/CodeEditorSpecimens.js'
import { Content } from './components/Content.js'
import { Controls } from './components/Controls.js'
import { GenerateSpecimens } from './components/GenerateSpecimens.js'
import { LayoutSpecimens } from './components/LayoutSpecimens.js'
import { LongListSpecimens } from './components/LongListSpecimens.js'
import { Narrow } from './components/Narrow.js'
import { Panels } from './components/Panels.js'
import { PackagesSpecimens } from './components/PackagesSpecimens.js'
import { ProblemsSpecimens } from './components/ProblemsSpecimens.js'
import { ProductPanelSpecimens } from './components/ProductPanelSpecimens.js'
import { PromptBoxes } from './components/PromptBoxes.js'
import { RunControls } from './components/RunControls.js'
import { SecretsSpecimens } from './components/SecretsSpecimens.js'
import { SelectSpecimens } from './components/SelectSpecimens.js'
import { StageListSpecimens } from './components/StageListSpecimens.js'
import { StagePanelSpecimens } from './components/StagePanelSpecimens.js'
import { ImageTabSpecimens } from './components/ImageTabSpecimens.js'
import { StructureSpecimens } from './components/StructureSpecimens.js'
import { ComponentTypePanelSpecimens } from './components/ComponentTypePanelSpecimens.js'
import { TableSpecimens } from './components/TableSpecimens.js'
import { AppBarBuildSpecimens } from './components/AppBarBuildSpecimens.js'
import { MenuButtonSpecimens } from './components/MenuButtonSpecimens.js'
import { MenuSpecimens } from './components/MenuSpecimens.js'
import { TabsSpecimens } from './components/TabsSpecimens.js'
import { TaskSpecimens } from './components/TaskSpecimens.js'
import { UndoBarSpecimens } from './components/UndoBarSpecimens.js'
import { ViewSpecimens } from './components/ViewSpecimens.js'
import { WishBoxSpecimens } from './components/WishBoxSpecimens.js'
import { WorkbenchScriptFault } from './components/WorkbenchScriptFault.js'

/**
 * The components of the workbench, each in each state. One file of `components/` holds each group of specimens.
 * Each `SpecimenGroup` has its own test id for its screenshot and its axe check.
 */
export const Components = () => (
  <Section id='components' title='Components' stacked>
    <SpecimenGroup group='forms'>
      <AppBarAndZeroState />
      <WorkbenchScriptFault />
      <Buttons />
      <Controls />
      <SelectSpecimens />
    </SpecimenGroup>
    <SpecimenGroup group='panels'>
      <PromptBoxes />
      <Panels />
      <Content />
      <Narrow />
    </SpecimenGroup>
    <SpecimenGroup group='product'>
      <ProductPanelSpecimens />
    </SpecimenGroup>
    <SpecimenGroup group='structure'>
      <StructureSpecimens />
    </SpecimenGroup>
    <SpecimenGroup group='assets'>
      <AssetSpecimens />
    </SpecimenGroup>
    <SpecimenGroup group='long-lists'>
      <LongListSpecimens />
    </SpecimenGroup>
    <SpecimenGroup group='run'>
      <RunControls />
    </SpecimenGroup>
    <SpecimenGroup group='tabs'>
      <TabsSpecimens />
    </SpecimenGroup>
    <SpecimenGroup group='menu'>
      <MenuSpecimens />
    </SpecimenGroup>
    <SpecimenGroup group='menu-button'>
      <MenuButtonSpecimens />
    </SpecimenGroup>
    <SpecimenGroup group='app-bar'>
      <AppBarBuildSpecimens />
    </SpecimenGroup>
    <SpecimenGroup group='tables'>
      <TableSpecimens />
    </SpecimenGroup>
    <SpecimenGroup group='problems'>
      <ProblemsSpecimens />
    </SpecimenGroup>
    <SpecimenGroup group='type-panel'>
      <ComponentTypePanelSpecimens />
      <CodeEditorSpecimens />
    </SpecimenGroup>
    <SpecimenGroup group='packages'>
      <PackagesSpecimens />
    </SpecimenGroup>
    <SpecimenGroup group='secrets'>
      <SecretsSpecimens />
    </SpecimenGroup>
    <SpecimenGroup group='wish-box'>
      <WishBoxSpecimens />
    </SpecimenGroup>
    <SpecimenGroup group='views'>
      <ViewSpecimens />
    </SpecimenGroup>
    <SpecimenGroup group='undo-bar'>
      <UndoBarSpecimens />
    </SpecimenGroup>
    <SpecimenGroup group='layout'>
      <LayoutSpecimens />
    </SpecimenGroup>
    <SpecimenGroup group='tasks'>
      <TaskSpecimens />
    </SpecimenGroup>
    <SpecimenGroup group='stages'>
      <StageListSpecimens />
    </SpecimenGroup>
    <SpecimenGroup group='stage-panel'>
      <StagePanelSpecimens />
    </SpecimenGroup>
    <SpecimenGroup group='image-tab'>
      <ImageTabSpecimens />
    </SpecimenGroup>
    <SpecimenGroup group='add-image'>
      <AddImageSpecimens />
    </SpecimenGroup>
    <SpecimenGroup group='history'>
      <HistorySpecimens />
    </SpecimenGroup>
    <SpecimenGroup group='generate'>
      <GenerateSpecimens />
    </SpecimenGroup>
  </Section>
)
