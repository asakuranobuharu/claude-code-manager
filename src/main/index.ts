import { app, BrowserWindow, ipcMain, Notification, shell } from 'electron'
import { join } from 'path'
import { SessionManager } from './services/SessionManager'
import { SettingsStore } from './services/SettingsStore'
import { StateNotificationServer } from './services/StateNotificationServer'
import { setupSessionIPC } from './ipc/session'
import { setupSettingsIPC } from './ipc/settings'

let mainWindow: BrowserWindow | null = null
let sessionManager: SessionManager
let settingsStore: SettingsStore
let stateNotificationServer: StateNotificationServer

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    },
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 15, y: 15 },
    backgroundColor: '#1e1e2e'
  })

  // Initialize services
  settingsStore = new SettingsStore()
  sessionManager = new SessionManager(settingsStore, mainWindow)

  // Start state notification server for hooks
  stateNotificationServer = new StateNotificationServer()
  stateNotificationServer
    .start()
    .then((port) => {
      console.log(`State notification server started on port ${port}`)
    })
    .catch((error) => {
      console.error('Failed to start state notification server:', error)
    })

  // Connect state notifications to session manager
  stateNotificationServer.on('state-change', (notification) => {
    sessionManager.handleStateNotification(notification)
  })

  // Setup IPC handlers
  setupSessionIPC(ipcMain, sessionManager)
  setupSettingsIPC(ipcMain, settingsStore)

  // Handle external links
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  // Load the app
  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://localhost:5173')
    mainWindow.webContents.openDevTools()
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

// Notification handler
ipcMain.handle('show-notification', async (_event, { title, body }) => {
  if (Notification.isSupported()) {
    const notification = new Notification({ title, body })
    notification.show()
    return true
  }
  return false
})

// Dialog handlers
ipcMain.handle('select-directory', async () => {
  const { dialog } = await import('electron')
  const result = await dialog.showOpenDialog(mainWindow!, {
    properties: ['openDirectory']
  })
  return result.canceled ? null : result.filePaths[0]
})

app.whenReady().then(() => {
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  // Stop all sessions before quitting
  if (sessionManager) {
    sessionManager.stopAllSessions()
  }

  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  if (sessionManager) {
    sessionManager.stopAllSessions()
  }
  if (stateNotificationServer) {
    stateNotificationServer.stop()
  }
})
