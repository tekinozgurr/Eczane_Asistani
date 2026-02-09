const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electron', {
    loadData: () => ipcRenderer.invoke('get-data'),
    saveData: (data) => ipcRenderer.send('save-data', data)
});