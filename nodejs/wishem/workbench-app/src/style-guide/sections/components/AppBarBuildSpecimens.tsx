import { ThemeScope } from '@thrashplay/wishem-ui'
import { AppBar } from '../../../components/AppBar.js'
import { useSectionTheme } from '../../Section.js'
import { Specimen } from '../../Specimen.js'

const noop = () => undefined

const FAILED_LINES = [
  'wishem: the product scripts product/scripts cannot be loaded: Unexpected token } in Roll.ts',
  'wishem: the build stops before the scripts are bundled',
]

/**
 * The app bar with the project name and the build control. The specimens have their own scope, so the open popup is
 * inside the screenshot element of the group.
 */
export const AppBarBuildSpecimens = () => {
  const theme = useSectionTheme() ?? 'light'
  return (
    <ThemeScope theme={theme}>
      <div className='grid gap-5'>
        <Specimen label='App bar, project name'>
          <AppBar title='Wishem' project='my-game' onBuild={noop} />
        </Specimen>
        <Specimen label='App bar, long project name'>
          <div className='w-[260px]'>
            <AppBar title='Wishem' project='a-project-folder-with-a-very-long-name' onBuild={noop} />
          </div>
        </Specimen>
        <Specimen label='App bar, menu open'>
          <div className='h-[160px]'>
            <AppBar title='Wishem' project='my-game' onBuild={noop} guideHref='/guide/' menuOpen />
          </div>
        </Specimen>
        <Specimen label='App bar, building'>
          <AppBar title='Wishem' project='my-game' onBuild={noop} build={{ state: 'running' }} />
        </Specimen>
        <Specimen label='App bar, built'>
          <AppBar title='Wishem' project='my-game' onBuild={noop} build={{ state: 'done', folder: 'build/my-game' }} />
        </Specimen>
        <Specimen label='App bar, build failed'>
          <AppBar title='Wishem' project='my-game' onBuild={noop} build={{ state: 'failed', lines: FAILED_LINES }} />
        </Specimen>
      </div>
    </ThemeScope>
  )
}
