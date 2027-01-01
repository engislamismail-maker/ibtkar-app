
// ⬇️ (النسخة التجريبية) التحديث من جوّه البرنامج: بينزّل ملف التسطيب الجديد ويشغّله.
// الملف ده بيتحط آخر main.js وقت بناء النسخة التجريبية بس (draft.yml).
ipcMain.handle('ibtkar:download-update', async (e, url) => {
  try {
    if (!/^https:\/\/github\.com\/engislamismail-maker\/ibtkar-app\/releases\/download\//.test(String(url))) return { ok: false, error: 'bad url' };
    const res = await net.fetch(url, { redirect: 'follow' });
    if (!res.ok || !res.body) return { ok: false, error: 'HTTP ' + res.status };
    const total = Number(res.headers.get('content-length')) || 0;
    const file = path.join(app.getPath('temp'), 'ibtkar-update-setup.exe');
    const out = fs.createWriteStream(file);
    const reader = res.body.getReader();
    let done = 0, last = -1;
    for (;;) {
      const { value, done: end } = await reader.read();
      if (end) break;
      out.write(Buffer.from(value));
      done += value.length;
      const pct = total ? Math.floor(done * 100 / total) : 0;
      if (pct !== last) { last = pct; try { e.sender.send('ibtkar:update-progress', pct); } catch (err) {} }
    }
    await new Promise((ok, bad) => { out.end(ok); out.on('error', bad); });
    const err = await shell.openPath(file);
    if (err) return { ok: false, error: err };
    setTimeout(() => app.quit(), 1500);
    return { ok: true };
  } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
});
