/* ===== openDailyReport ===== */
function openDailyReport(){
  if(!activeProjectDashboardId) return;
  document.getElementById('drDate').value = bdTodayStr();
  document.getElementById('drNote').value = '';
  renderDailyReport();
  document.getElementById('overlay-daily-report').classList.add('show');
}


/* ===== renderDailyReport ===== */
function renderDailyReport(){
  const p = (state.projects||[]).find(x=>x.id===activeProjectDashboardId); if(!p) return;
  const date = document.getElementById('drDate').value || bdTodayStr();
  const internal = document.getElementById('drMode').value==='internal';
  const note = document.getElementById('drNote').value.trim();
  const d = buildDailyReportData(p, date);
  const dateLabel = new Date(date+'T00:00:00').toLocaleDateString('ar-EG',{weekday:'long', day:'numeric', month:'long', year:'numeric', numberingSystem:'latn'});
  const total = d.expenses.reduce((s,e)=> s + (Number(e.amount)||0), 0);
  const helpers = d.workers.reduce((s,x)=> s + (Number(x.l.helpers)||0), 0);
  const empty = t=> `<div class="dr-empty">${t}</div>`;
  document.getElementById('drPreview').innerHTML = `<div class="dr-card" id="dr-card">
    <div class="dr-head"><div><div style="font-size:18px;font-weight:900;">تقرير يومي — ${escapeHtml(p.name)}</div>
      <div style="font-size:12.5px;color:#8C8177;">${dateLabel}${p.client ? ' · العميل: ' + escapeHtml(p.client) : ''}</div></div>
      <div style="font-weight:900;color:#D59663;">${escapeHtml((state.companyInfo && state.companyInfo.name) || 'IBTKAR')}</div></div>
    <h4>👷 في الموقع النهارده (${d.workers.length}${helpers ? ' + ' + helpers + ' مرافق' : ''})</h4>
    ${d.workers.length ? `<table>${d.workers.map(x=>`<tr><td><b>${escapeHtml(x.w.name)}</b>${x.w.role ? ' — ' + escapeHtml(x.w.role) : ''}</td><td>${escapeHtml(x.l.note || '')}</td></tr>`).join('')}</table>` : empty('مفيش أيام شغل متسجلة في اليوم ده')}
    <h4>✅ اللي خلص</h4>
    ${(d.done.length + d.snagsDone.length) ? `<table>${d.done.map(t=>`<tr><td>${escapeHtml(t.text||'')}</td></tr>`).join('')}${d.snagsDone.map(sn=>`<tr><td>🏁 ${escapeHtml(sn.task||sn.item||'')}</td></tr>`).join('')}</table>` : empty('مفيش مهام اتقفلت في اليوم ده')}
    <h4>⏭️ الجاي (التلات أيام الجاية)</h4>
    ${d.next.length ? `<table>${d.next.map(t=>`<tr><td>${escapeHtml(t.text||'')}</td><td class="n">${bdFmtDate(t.dueDate)}</td></tr>`).join('')}</table>` : empty('مفيش مهام متحددلها ميعاد قريب')}
    ${internal ? `<h4>💸 مصروفات اليوم (داخلي)</h4>${d.expenses.length ? `<table>${d.expenses.map(e=>`<tr><td>${escapeHtml(e.description || 'مصروف')}${e.method ? ' · ' + escapeHtml(e.method) : ''}</td><td class="n">${fmtMoney(e.amount)}</td></tr>`).join('')}<tr><td><b>الإجمالي</b></td><td class="n"><b>${fmtMoney(total)}</b></td></tr></table>` : empty('مفيش مصروفات في اليوم ده')}` : ''}
    ${p.progress!=null ? `<h4>📈 نسبة الإنجاز</h4><div style="height:9px;border-radius:9px;background:#E9E2D9;overflow:hidden;"><div style="height:100%;width:${Number(p.progress)||0}%;background:#6E8B74;"></div></div><div style="font-size:12px;color:#8C8177;margin-top:4px;">${Number(p.progress)||0}%</div>` : ''}
    ${note ? `<h4>📝 ملاحظة</h4><div style="font-size:13.5px;">${escapeHtml(note)}</div>` : ''}
    <div style="margin-top:14px;font-size:11px;color:#8C8177;">اتعمل أوتوماتيك من اللي اتسجل في التطبيق${internal ? ' · نسخة داخلية' : ''}</div>
  </div>
  <div class="hint">${internal ? '🔓 النسخة الداخلية فيها المصروفات.' : '🔒 نسخة العميل من غير أي أسعار أو مصروفات.'}</div>`;
}


/* ===== exportDailyReport ===== */
async function exportDailyReport(format){
  const card = document.getElementById('dr-card'); if(!card || !window.html2canvas) return;
  showToast('جاري تجهيز التقرير...');
  const canvas = await html2canvas(card, { scale:2, useCORS:true, backgroundColor:'#ffffff' });
  const p = (state.projects||[]).find(x=>x.id===activeProjectDashboardId);
  await shareCanvasFile(canvas, `تقرير-يومي-${(p && p.name || '').replace(/\s+/g,'-')}-${document.getElementById('drDate').value}`, format, 'تقرير يومي');
}
