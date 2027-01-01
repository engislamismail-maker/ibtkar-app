
// ⬇️ (النسخة التجريبية) التحديث من جوّه البرنامج
contextBridge.exposeInMainWorld('IbtkarDesktopUpdate', {
  download: (url) => ipcRenderer.invoke('ibtkar:download-update', url),
  onProgress: (cb) => ipcRenderer.on('ibtkar:update-progress', (_e, pct) => cb(pct))
});
