import { ipcMain, app, shell, dialog } from 'electron'
import { join } from 'node:path'
import { mkdirSync, readFileSync } from 'node:fs'
import { database, desktopStore, validate } from './database.mjs'
import { printJob, printerSettings } from './printing.mjs'

export async function installHandlers(origin, window) {
  const dir = join(app.getPath('userData'),'data')
  const db = database(dir)
  const profiles = join(app.getPath('userData'),'printers.json')
  const store = desktopStore(db)
  try {
    const existing = db.read()
    if (existing && !existing.state.settings.localUsers?.admin) throw new Error('Missing account settings')
  } catch {
    const choice = await dialog.showOpenDialog({
      title:'Database unreadable. Select a verified backup to recover or cancel to exit.',
      defaultPath:db.backups, filters:[{name:'Database backup', extensions:['json']}]
    })
    if (choice.canceled) throw new Error('Database unchanged. Recovery cancelled.')
    const backup = validate(JSON.parse(readFileSync(choice.filePaths[0],'utf8')))
    if (dialog.showMessageBoxSync({message:'Restore this database? The damaged file will be archived.',buttons:['Cancel','Restore']}) !== 1) throw new Error('Recovery cancelled.')
    db.save(backup,true)
  }
  function trusted(event) {
    return event.sender === window()?.webContents && event.senderFrame === event.sender.mainFrame &&
      new URL(event.senderFrame.url).origin === origin
  }
  ipcMain.on('storage',(event, action, value) => {
    try {
      if (!trusted(event)) throw new Error()
      if (action === 'read') event.returnValue = JSON.stringify(store.read())
      else if (action === 'write') {
        store.write(JSON.parse(value))
        event.returnValue = true
      } else event.returnValue = false
    } catch {
      event.returnValue = action === 'read' ? '' : false
    }
  })
  let printing = false
  ipcMain.handle('pos',async (event, action, value) => {
    if (!trusted(event)) throw new Error('Unknown sender')
    if (action === 'session') return { ...store.session(), version: app.getVersion() }
    if (action === 'login') return store.login(value)
    if (!store.role) throw new Error('Sign in first')
    if (action === 'printers') return {
      profiles: printerSettings(profiles),
      queues: (await event.sender.getPrintersAsync()).map(p => ({ name:p.name, label:p.displayName || p.name }))
    }
    if (action === 'print' && ['receipt','tags'].includes(value)) {
      if (printing) throw new Error('Already printing')
      printing = true
      try {
        await printJob(event.sender,value,printerSettings(profiles)[value])
      } finally { printing = false }
      return
    }
    if (store.role !== 'admin') throw new Error('Administrator required')
    if (action === 'configure') return printerSettings(profiles,value)
    if (action === 'backups') {
      mkdirSync(db.backups,{recursive:true})
      return shell.openPath(db.backups)
    }
    if (action === 'restore') {
      const current = store.read()?.state
      const {customers,orders,items,payments,settings,staff = current?.staff ?? [],sofas = current?.sofas ?? []} = JSON.parse(value)
      store.write({version:0,state:{customers,orders,items,payments,settings,staff,sofas}},true)
      return
    }
    throw new Error('Invalid action')
  })
}
