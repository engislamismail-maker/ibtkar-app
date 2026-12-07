// نسخة الكمبيوتر من إبتكار: نفس index.html جوّه شباك برنامج عادي (Electron)،
// ونفس قاعدة بيانات Firebase، فالبيانات متزامنة مع الموبايلات.
const { app, BrowserWindow, protocol, net, shell, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const WWW = path.join(__dirname, 'www');

// the page is served from app://ibtkar/ — a fixed, secure origin, so saved data (localStorage) stays put
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }
]);

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 400,
    minHeight: 500,
    title: 'إبتكار',
    icon: path.join(WWW, 'icon-512.png'),
    backgroundColor: '#F5F1EC',
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, spellcheck: false, preload: path.join(__dirname, 'preload.js') }
  });

  // links to the outside world (WhatsApp, Facebook, maps...) open in the normal browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(https?|mailto|tel|whatsapp):/i.test(url)) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    // images / files opened from inside the app get their own small window
    return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, backgroundColor: '#2E2A2C' } };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('app://')) {
      e.preventDefault();
      if (/^(https?|mailto|tel|whatsapp):/i.test(url)) shell.openExternal(url);
    }
  });

  win.loadURL('app://ibtkar/index.html');
}

app.on('second-instance', () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

// 💾 نسخة احتياطية يومية: فولدر "IBTKAR Backups" على سطح المكتب — ملف واحد لكل يوم اتفتح فيه البرنامج،
// بنحتفظ بآخر ٦٠ ملف
const KEEP_DAYS = 60;
function backupDir() { return path.join(app.getPath('desktop'), 'IBTKAR Backups'); }
ipcMain.handle('ibtkar:daily-backup', async (_e, { json, day }) => {
  try {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(day)) || typeof json !== 'string' || json.length < 20) return { ok: false, error: 'bad data' };
    const dir = backupDir();
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `ibtkar-backup-${day}.json`);
    if (fs.existsSync(file)) return { ok: true, already: true, path: file };
    fs.writeFileSync(file + '.tmp', json, 'utf8');
    fs.renameSync(file + '.tmp', file);
    const old = fs.readdirSync(dir).filter(f => /^ibtkar-backup-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
    old.slice(0, Math.max(0, old.length - KEEP_DAYS)).forEach(f => { try { fs.unlinkSync(path.join(dir, f)); } catch (err) {} });
    return { ok: true, path: file, size: json.length };
  } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
});
ipcMain.handle('ibtkar:backup-info', async () => {
  try {
    const dir = backupDir(); if (!fs.existsSync(dir)) return { dir, files: [] };
    const files = fs.readdirSync(dir).filter(f => /^ibtkar-backup-.*\.json$/.test(f)).sort().reverse();
    return { dir, files };
  } catch (err) { return { dir: backupDir(), files: [], error: String(err) }; }
});
ipcMain.handle('ibtkar:open-backup-folder', async () => { const d = backupDir(); fs.mkdirSync(d, { recursive: true }); return shell.openPath(d); });

app.whenReady().then(() => {
  protocol.handle('app', (request) => {
    const { pathname } = new URL(request.url);
    const file = path.normalize(path.join(WWW, decodeURIComponent(pathname)));
    if (!file.startsWith(WWW)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  createWindow();
});

app.on('window-all-closed', () => app.quit());
