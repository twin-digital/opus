import { Section } from '../Section.js'
import { AppBarAndZeroState } from './components/AppBarAndZeroState.js'
import { AssetSpecimens } from './components/AssetSpecimens.js'
import { Buttons } from './components/Buttons.js'
import { Content } from './components/Content.js'
import { Controls } from './components/Controls.js'
import { Narrow } from './components/Narrow.js'
import { Panels } from './components/Panels.js'
import { ProductPanelSpecimens } from './components/ProductPanelSpecimens.js'
import { PromptBoxes } from './components/PromptBoxes.js'
import { RunControls } from './components/RunControls.js'
import { SelectSpecimens } from './components/SelectSpecimens.js'
import { ComponentTypePanelSpecimens } from './components/ComponentTypePanelSpecimens.js'
import { TabsSpecimens } from './components/TabsSpecimens.js'
import { WishBoxSpecimens } from './components/WishBoxSpecimens.js'
import { WorkbenchScriptFault } from './components/WorkbenchScriptFault.js'

/**
 * The components of the workbench, each in each state. One file of `components/` holds each group.
 */
export const Components = () => (
  <Section id='components' title='Components' stacked>
    <AppBarAndZeroState />
    <WorkbenchScriptFault />
    <Buttons />
    <Controls />
    <SelectSpecimens />
    <PromptBoxes />
    <Panels />
    <Content />
    <Narrow />
    <ProductPanelSpecimens />
    <AssetSpecimens />
    <RunControls />
    <TabsSpecimens />
    <ComponentTypePanelSpecimens />
    <WishBoxSpecimens />
  </Section>
)
