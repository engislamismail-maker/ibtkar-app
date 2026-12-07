// جسر صغير بين البرنامج (الصفحة) والويندوز: نسخة احتياطية يومية في فولدر على سطح المكتب
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('IbtkarDesktop', {
  isDesktop: true,
  // بيكتب نسخة النهارده لو لسه ما اتكتبتش — ومرة واحدة في اليوم بس
  saveDailyBackup: (json, day) => ipcRenderer.invoke('ibtkar:daily-backup', { json, day }),
  backupInfo: () => ipcRenderer.invoke('ibtkar:backup-info'),
  openBackupFolder: () => ipcRenderer.invoke('ibtkar:open-backup-folder')
});
