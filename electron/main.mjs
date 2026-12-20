import { app, BrowserWindow, dialog, shell } from 'electron'
import { installHandlers } from './ipc.mjs'
import { readFileSync } from 'node:fs'
import updater from 'electron-updater'
import { join } from 'node:path'
import { createPosServer } from '../server.mjs'

const { autoUpdater } = updater

let server
let mainWindow

async function startLocalServer() {
  const distDir = join(app.getAppPath(), 'dist')
  server = createPosServer({ distDir, desktop: true })

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Could not start the local POS server.')
  return `http://127.0.0.1:${address.port}`
}

function createWindow(url) {
  const iconPath = join(app.getAppPath(), 'build', 'icon.png')

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'Paul Drycleaners POS',
    icon: iconPath,
    backgroundColor: '#f7f4ef',
    autoHideMenuBar: true,  // hides the File/Edit/View menu bar; press Alt to show
    webPreferences: {
      preload: join(app.getAppPath(), 'electron', 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  mainWindow.webContents.on('will-navigate', (event, target) => {
    if (new URL(target).origin !== url) event.preventDefault()
  })
  mainWindow.webContents.session.setPermissionRequestHandler((_contents,_permission,callback) => callback(false))
  mainWindow.maximize()
  mainWindow.on('closed', () => { mainWindow = null })

  mainWindow.webContents.setWindowOpenHandler(({ url: targetUrl }) => {
    if (targetUrl.startsWith('https://wa.me/')) void shell.openExternal(targetUrl)
    return { action: 'deny' }
  })
  return mainWindow.loadURL(url)
}

function setUpUpdates() {
  if (!app.isPackaged || !JSON.parse(readFileSync(join(app.getAppPath(),'package.json'),'utf8')).signedRelease) return
  autoUpdater.autoInstallOnAppQuit = false
  autoUpdater.on('error', () => undefined)
  autoUpdater.on('update-downloaded', () => {
    const response = dialog.showMessageBoxSync({
      type: 'info',
      buttons: ['Install and restart', 'Later'],
      defaultId: 0,
      message: 'An update is ready to install.',
    })
    if (response === 0) autoUpdater.quitAndInstall()
  })
  const check = () => autoUpdater.checkForUpdates().catch(() => undefined)
  void check()
  setInterval(check, 6 * 3600000).unref()
}

app.on('second-instance', () => {
  if (!mainWindow) return
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.focus()
})

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else app.whenReady().then(async () => {
  try {
    const url = await startLocalServer()
    await installHandlers(url, () => mainWindow)
    await createWindow(url)
    app.on('activate', () => {
      if (!mainWindow) void createWindow(url)
    })
    setUpUpdates()
  } catch (error) {
    dialog.showErrorBox('Unable to start Paul Drycleaners POS', error instanceof Error ? error.message : String(error))
    app.quit()
  }
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => server?.close())
