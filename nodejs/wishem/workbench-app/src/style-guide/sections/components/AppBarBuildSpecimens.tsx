import { ThemeScope } from '@thrashplay/wishem-ui'
import { AppBar } from '../../../components/AppBar.js'
import { EXPORT_DOWNLOAD_PATH } from '../../../tools/page-parts.js'
import { useSectionTheme } from '../../Section.js'
import { Specimen } from '../../Specimen.js'

const noop = () => undefined

const EXPORT_LINES = [
  'wishem: the download of Electron 45.7.0 failed: getaddrinfo ENOTFOUND github.com',
  'wishem: the export stops before the zip is written',
]

const FAILED_LINES = [
  'wishem: the product scripts product/scripts cannot be loaded: Unexpected token } in Roll.ts',
  'wishem: the build stops before the scripts are bundled',
]

/**
 * The app bar with the project name, the build control, and the export control. The specimens have their own scope, so the open popup is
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
        <Specimen label='App bar, menu with export'>
          <div className='h-[160px]'>
            <AppBar title='Wishem' project='my-game' onBuild={noop} onExport={noop} menuOpen />
          </div>
        </Specimen>
        <Specimen label='App bar, exporting'>
          <AppBar
            title='Wishem'
            project='my-game'
            onBuild={noop}
            onExport={noop}
            exportState={{ state: 'running', step: 'electron' }}
          />
        </Specimen>
        <Specimen label='App bar, exported'>
          <AppBar
            title='Wishem'
            project='my-game'
            onBuild={noop}
            onExport={noop}
            exportState={{ state: 'done', file: 'build/my-game-windows.zip' }}
            exportHref={EXPORT_DOWNLOAD_PATH}
          />
        </Specimen>
        <Specimen label='App bar, export failed'>
          <AppBar
            title='Wishem'
            project='my-game'
            onBuild={noop}
            onExport={noop}
            exportState={{ state: 'failed', lines: EXPORT_LINES }}
          />
        </Specimen>
        <Specimen label='App bar, building and exporting'>
          <AppBar
            title='Wishem'
            project='my-game'
            onBuild={noop}
            onExport={noop}
            build={{ state: 'running' }}
            exportState={{ state: 'running', step: 'zip' }}
          />
        </Specimen>
      </div>
    </ThemeScope>
  )
}
