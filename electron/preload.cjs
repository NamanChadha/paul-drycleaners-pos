const { contextBridge, ipcRenderer } = require('electron')
const invoke = (action, value) => ipcRenderer.invoke('pos', action, value)
contextBridge.exposeInMainWorld('pos', {
  session: () => invoke('session'),
  login: input => invoke('login',input),
  read: () => ipcRenderer.sendSync('storage','read'),
  write: text => ipcRenderer.sendSync('storage','write',text),
  restore: text => invoke('restore',text),
  backups: () => invoke('backups'),
  printers: () => invoke('printers'),
  configure: profiles => invoke('configure',profiles),
  print: kind => invoke('print',kind),
  mac: process.platform === 'darwin'
})
