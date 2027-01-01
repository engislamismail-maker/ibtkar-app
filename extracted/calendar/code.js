/* ===== JS الكالندر ===== */

/* =====================================================================================
   📅 الكالندر: شهر كامل فوق (كل يوم عليه علامات بلون نوعه) — تدوس على يوم تشوف اللي فيه
   وتضيف عليه: مقاول/عامل شغال من يوم لحد يوم، ميعاد، دفعة، ملحوظة. وتحت: الأيام الجاية.
   state.calEvents = [{ id, kind, title, project, from, to, time, note, by, createdAt }]
   ===================================================================================== */
const CAL_KINDS = {
  work: { ic: '👷', name: 'شغل / مقاول', color: '#D59663' },
  meet: { ic: '📌', name: 'ميعاد / زيارة', color: '#2E2A2C' },
  pay:  { ic: '💰', name: 'دفعة فلوس', color: '#C2547A' },
  note: { ic: '📝', name: 'ملحوظة', color: '#6E8B74' }
};
let calMonth = (()=>{ const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); })();
let calSel = null, calEditId = null;
const calToday = ()=> todayStrFrom(new Date());
const calFmt = (s, o)=> new Date(s + 'T00:00:00').toLocaleDateString('ar-EG', o || { day: 'numeric', month: 'long', numberingSystem: 'latn' });
const calDaysBetween = (a, b)=> Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);
function calEventsOn(ds){ return (state.calEvents||[]).filter(e=> e && e.from && ds >= e.from && ds <= (e.to || e.from)); }

// كل اللي في اليوم: من الكالندر نفسه + أيام شغل العمال + زيارات الموردين + المهام + الاستلام + تذكير الدفعات + أقساط العملا
function calItems(ds){
  const out = [];
  calEventsOn(ds).forEach(e=>{
    const k = CAL_KINDS[e.kind] || CAL_KINDS.note, span = e.to && e.to !== e.from;
    out.push({ kind: e.kind, ic: k.ic, color: k.color, title: e.title, sub: [e.project ? '📍 ' + projLabel(e.project) : '', e.time || '', span ? `يوم ${calDaysBetween(e.from, ds) + 1} من ${calDaysBetween(e.from, e.to) + 1} (${calFmt(e.from, {day:'numeric', month:'numeric', numberingSystem:'latn'})} ← ${calFmt(e.to, {day:'numeric', month:'numeric', numberingSystem:'latn'})})` : ''].filter(Boolean).join(' · '), note: e.note, id: e.id, by: e.by });
  });
  try{ getPaymentRemindersForDate(ds).forEach(r=> out.push({ kind: 'pay', ic: '💰', color: CAL_KINDS.pay.color, title: `دفعة ${r.type==='worker' ? 'مقاولة عامل' : 'مورد'}: ${r.personName}`, sub: r.amount ? 'إجمالي ' + fmtMoney(r.amount) : '', note: r.note, sys: true })); }catch(e){}
  try{ (state.projects||[]).filter(p=> !p.archived).forEach(p=> installmentsStatus(p).forEach(i=>{ if(i.dueDate===ds && i.left>0) out.push({ kind: 'pay', ic: '💳', color: CAL_KINDS.pay.color, title: `قسط عميل: ${p.name}`, sub: `${i.what || ''} — باقي ${fmtMoney(i.left)}`, sys: true }); })); }catch(e){}
  try{ getWorkerLogsForDate(ds).forEach(({worker, log})=> out.push({ kind: 'work', ic: '👷', color: CAL_KINDS.work.color, title: worker.name, sub: '📍 ' + projLabel(log.project) + ' · يوم شغل متسجل', sys: true })); }catch(e){}
  try{ getSupplierVisitsForDate(ds).forEach(({supplier, job})=> out.push({ kind: 'meet', ic: '🔧', color: CAL_KINDS.meet.color, title: supplier.name, sub: `${job.type||''} — 📍 ${projLabel(job.project)}`, sys: true })); }catch(e){}
  try{ getBoardTasksForDate(ds).forEach(t=> out.push({ kind: 'note', ic: '🗒️', color: CAL_KINDS.note.color, title: t.text, sub: t.assignedTo ? 'مطلوب من: ' + bdPersonName(t.assignedTo) : '', sys: true })); }catch(e){}
  try{ getSnagRowsForDate(ds).forEach(({project, row})=> out.push({ kind: 'note', ic: '🏁', color: CAL_KINDS.note.color, title: row.task || row.category || '', sub: '📁 ' + project.name, sys: true })); }catch(e){}
  return out;
}
function calRow(it){
  return `<div class="calx-row" style="--k:${it.color}" ${it.id ? `onclick="calOpenForm(null,'${it.id}')"` : ''}>
    <div class="calx-ic">${it.ic}</div>
    <div class="calx-main"><b>${escapeHtml(it.title || '')}</b>${it.sub ? `<small>${escapeHtml(it.sub)}</small>` : ''}${it.note ? `<small class="calx-note">${escapeHtml(it.note)}</small>` : ''}</div>
    ${it.id ? '<span class="calx-edit">✏️</span>' : ''}
  </div>`;
}
renderWeekCalendar = function(){
  const wrap = document.getElementById('weekcal-content'); if(!wrap) return;
  const y = calMonth.getFullYear(), m = calMonth.getMonth(), today = calToday();
  if(!calSel) calSel = today;
  const first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate();
  let grid = '<div class="cal-weekdays">' + ['أحد','اتنين','تلات','أربع','خميس','جمعة','سبت'].map(d=> `<div>${d}</div>`).join('') + '</div><div class="cal-grid calx-grid">';
  for(let i=0;i<first;i++) grid += '<div class="cal-cell empty"></div>';
  for(let d=1; d<=days; d++){
    const ds = `${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const items = calItems(ds), kinds = [...new Set(items.map(i=> i.color))].slice(0, 4);
    const bars = calEventsOn(ds).filter(e=> e.to && e.to !== e.from).slice(0, 2);
    grid += `<div class="cal-cell ${ds===today ? 'today' : ''} ${ds===calSel ? 'selected' : ''} ${items.length ? 'has-logs' : ''}" onclick="calPick('${ds}')">
      <div>${d}</div>
      ${kinds.length ? `<div class="calx-dots">${kinds.map(c=> `<i style="background:${c}"></i>`).join('')}</div>` : ''}
      ${bars.map(e=> `<div class="calx-bar ${ds===e.from ? 's' : ''} ${ds===e.to ? 'e' : ''}" style="background:${(CAL_KINDS[e.kind]||CAL_KINDS.note).color}"></div>`).join('')}
    </div>`;
  }
  grid += '</div>';
  const sel = calItems(calSel);
  let upcoming = '';
  for(let i=1;i<=7;i++){
    const d = new Date(); d.setDate(d.getDate() + i); const ds = todayStrFrom(d), it = calItems(ds);
    if(!it.length) continue;
    upcoming += `<div class="calx-up" onclick="calPick('${ds}', true)"><div class="calx-up-h">${AR_WEEKDAY_NAMES[d.getDay()]} <span>${calFmt(ds)}</span><em>${it.length}</em></div>${it.slice(0, 3).map(calRow).join('')}${it.length > 3 ? `<div class="hint">+${it.length - 3} كمان</div>` : ''}</div>`;
  }
  wrap.innerHTML = `
    <div class="calx-card">
      <div class="calx-month">
        <button type="button" class="btn btn-ghost btn-sm" onclick="calMove(-1)" title="الشهر اللي فات">›</button>
        <b>${calMonth.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric', numberingSystem: 'latn' })}</b>
        <button type="button" class="btn btn-ghost btn-sm" onclick="calMove(1)" title="الشهر الجاي">‹</button>
      </div>
      ${grid}
      <div class="calx-legend">${Object.values(CAL_KINDS).map(k=> `<span><i style="background:${k.color}"></i>${k.name}</span>`).join('')}</div>
      ${calSel !== today || m !== new Date().getMonth() ? `<button type="button" class="btn btn-ghost btn-sm" style="margin-top:6px;" onclick="calGoToday()">📍 النهارده</button>` : ''}
    </div>
    <div class="calx-card calx-day">
      <div class="calx-day-h"><div><b>${AR_WEEKDAY_NAMES[new Date(calSel + 'T00:00:00').getDay()]}</b> ${calFmt(calSel, { day: 'numeric', month: 'long', year: 'numeric', numberingSystem: 'latn' })}${calSel===today ? ' <span class="weekcal-today-tag">النهاردة</span>' : ''}</div>
        <button type="button" class="btn btn-gold btn-sm" onclick="calOpenForm('${calSel}')">➕ ضيف</button></div>
      ${sel.length ? sel.map(calRow).join('') : '<div class="no-hist" style="padding:12px 0;">مفيش حاجة في اليوم ده — دوس ➕ ضيف</div>'}
    </div>
    ${upcoming ? `<div class="sub" style="margin:14px 2px 6px;">🗓️ الأيام الجاية</div>${upcoming}` : ''}`;
};
function calPick(ds, scroll){ calSel = ds; const d = new Date(ds + 'T00:00:00'); calMonth = new Date(d.getFullYear(), d.getMonth(), 1); renderWeekCalendar(); if(scroll) window.scrollTo({ top: 0, behavior: 'smooth' }); }
function calMove(n){ calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + n, 1); renderWeekCalendar(); }
function calGoToday(){ calPick(calToday()); }

// صفحة الكالندر جوّه نفس الإطار بتاع باقي الصفحات (كانت برّه فبيبان فوقها فراغ) + أيقونة الهوية
{ const v = document.getElementById('view-weekcal'), w = document.querySelector('.wrap'); if(v && w && v.parentElement !== w) w.appendChild(v); }
try{ const ic = document.getElementById('weekcal-brand-ic'); if(ic) ic.innerHTML = brandIcon(brandIconForEmoji('📅') || 'calendar', { circle: true, size: 46 }); }catch(e){}
// ➕ / ✏️ الفورم
function calOpenForm(ds, id){
  const e = id ? (state.calEvents||[]).find(x=> x.id===id) : null; if(id && !e) return;
  calEditId = e ? e.id : null;
  const from = e ? e.from : (ds || calSel || calToday()), to = e ? (e.to || e.from) : from;
  const names = [...new Set([...(state.workers||[]).map(w=> w.name), ...(state.suppliers||[]).map(s=> s.name)].filter(Boolean))];
  const projs = (state.projects||[]).filter(p=> !p.archived).map(p=> p.name);
  const ov = document.createElement('div'); ov.className = 'overlay show'; ov.id = 'overlay-calx';
  ov.innerHTML = `<div class="modal" style="max-width:440px;"><button type="button" class="modal-close">×</button>
    <h2>${e ? '✏️ تعديل' : '📅 ضيف على الكالندر'}</h2>
    <div class="calx-kinds">${Object.entries(CAL_KINDS).map(([k, v])=> `<button type="button" data-k="${k}" style="--k:${v.color}" class="${(e ? e.kind : 'work')===k ? 'on' : ''}">${v.ic}<span>${v.name}</span></button>`).join('')}</div>
    <div class="field"><label data-tl>مين / إيه</label><input type="text" data-f="title" list="calx-names" placeholder="مثلاً: حنفي — زاز، أو اجتماع مع العميل" value="${escapeHtml(e ? e.title : '')}"><datalist id="calx-names">${names.map(n=> `<option value="${escapeHtml(n)}">`).join('')}</datalist></div>
    <div class="field"><label>المشروع</label><select data-f="project"><option value="">— من غير مشروع —</option>${projs.map(n=> `<option ${e && e.project===n ? 'selected' : ''}>${escapeHtml(n)}</option>`).join('')}</select></div>
    <div class="calx-2"><div class="field"><label>من يوم</label><input type="date" data-f="from" value="${from}"></div><div class="field"><label>لحد يوم</label><input type="date" data-f="to" value="${to}"></div></div>
    <div class="calx-quick">${[1,2,3,5,7].map(n=> `<button type="button" data-n="${n}">${n === 1 ? 'يوم واحد' : n + ' أيام'}</button>`).join('')}</div>
    <div class="field"><label>الساعة (اختياري)</label><input type="time" data-f="time" value="${e && e.time ? e.time : ''}"></div>
    <div class="field"><label>ملحوظة (اختياري)</label><textarea data-f="note" rows="2" placeholder="مثلاً: هيخلّص محارة الحمامات">${escapeHtml(e && e.note || '')}</textarea></div>
    <div class="modal-actions"><button type="button" class="btn btn-primary btn-full" data-save>حفظ</button></div>
    ${e ? '<div class="modal-actions"><button type="button" class="btn btn-ghost btn-full" data-del style="color:var(--rose);">مسح</button></div>' : ''}
  </div>`;
  const q = s=> ov.querySelector(s), f = k=> q(`[data-f="${k}"]`);
  let kind = e ? e.kind : 'work';
  const tl = { work: 'مين اللي شغال (مقاول / عامل)', meet: 'الميعاد مع مين / إيه', pay: 'الدفعة لمين / من مين', note: 'الملحوظة' };
  const setKind = k=>{ kind = k; ov.querySelectorAll('[data-k]').forEach(b=> b.classList.toggle('on', b.dataset.k===k)); q('[data-tl]').textContent = tl[k]; };
  setKind(kind);
  ov.querySelectorAll('[data-k]').forEach(b=> b.onclick = ()=> setKind(b.dataset.k));
  ov.querySelectorAll('[data-n]').forEach(b=> b.onclick = ()=>{ const d = new Date(f('from').value + 'T00:00:00'); d.setDate(d.getDate() + Number(b.dataset.n) - 1); f('to').value = todayStrFrom(d); });
  f('from').onchange = ()=>{ if(!f('to').value || f('to').value < f('from').value) f('to').value = f('from').value; };
  q('.modal-close').onclick = ()=> ov.remove();
  q('[data-save]').onclick = async ()=>{
    const title = f('title').value.trim(); if(!title){ showToast('اكتب مين أو إيه'); return; }
    let a = f('from').value, b = f('to').value || a; if(!a){ showToast('اختار اليوم'); return; } if(b < a) [a, b] = [b, a];
    const rec = { kind, title, project: f('project').value, from: a, to: b, time: f('time').value, note: f('note').value.trim() };
    state.calEvents = state.calEvents || [];
    if(calEditId){ Object.assign(state.calEvents.find(x=> x.id===calEditId) || {}, rec); }
    else state.calEvents.push({ id: uid(), ...rec, by: getDeviceUser() || '', createdAt: new Date().toISOString() });
    ov.remove(); calSel = a; await saveState(); renderWeekCalendar(); try{ widgetPush(true); }catch(e){}
    showToast(calEditId ? 'اتعدّل' : `📅 اتحط في الكالندر${b !== a ? ` (${calDaysBetween(a, b) + 1} أيام)` : ''}`);
  };
  const del = q('[data-del]'); if(del) del.onclick = async ()=>{
    if(!(await v2Confirm('تمسح ده من الكالندر؟', 'امسح', 'لا'))) return;
    state.calEvents = (state.calEvents||[]).filter(x=> x.id !== calEditId); ov.remove(); await saveState(); renderWeekCalendar();
  };
  document.body.appendChild(ov);
}
// العلامة الحمرا على زرار الكالندر: الدفعات اللي النهارده كمان


/* ===== renderWeekCalendar ===== */
function renderWeekCalendar(){
  const wrap = document.getElementById('weekcal-content');
  if(!wrap) return;
  const today = new Date();
  let html = '';
  for(let i=0;i<7;i++){
    const d = new Date(today);
    d.setDate(d.getDate()+i);
    html += weekCalDayBox(todayStrFrom(d), i);
  }
  wrap.innerHTML = html;
}


/* ===== weekCalDayBox ===== */
function weekCalDayBox(dateStr, dayIndex){
  const d = new Date(dateStr + 'T00:00:00');
  const dayName = AR_WEEKDAY_NAMES[d.getDay()];
  const dateLabel = d.toLocaleDateString('ar-EG', {day:'numeric', month:'long', numberingSystem:'latn'});
  const todayStr = new Date().toISOString().slice(0,10);
  const isToday = dateStr === todayStr;

  const workerEntries = getWorkerLogsForDate(dateStr);
  const supplierVisits = getSupplierVisitsForDate(dateStr);
  const tasks = getBoardTasksForDate(dateStr);
  const snagRows = getSnagRowsForDate(dateStr);
  const reminders = getPaymentRemindersForDate(dateStr);
  const totalCount = workerEntries.length + supplierVisits.length + tasks.length + snagRows.length + reminders.length;

  let sections = '';
  if(reminders.length){
    sections += reminders.map(r=>`
      <div class="weekcal-row weekcal-reminder">
        <div class="weekcal-row-icon">💰</div>
        <div class="weekcal-row-main">
          <b>خلي بالك — دفعة ${escapeHtml(r.type==='worker'?'مقاولة عامل':'مورد')}</b>
          <div>${escapeHtml(r.personName)}${r.amount ? ' — إجمالي ' + fmtMoney(r.amount) : ''}</div>
          ${r.note ? `<div style="opacity:0.8;">${escapeHtml(r.note)}</div>` : ''}
        </div>
        <button type="button" class="qe-row-del" onclick="dismissPaymentReminder('${r.id}')">✕</button>
      </div>`).join('');
  }
  if(workerEntries.length){
    sections += workerEntries.map(({worker,log})=>`
      <div class="weekcal-row">
        <div class="weekcal-row-icon">👷</div>
        <div class="weekcal-row-main"><b>${escapeHtml(worker.name)}</b><div>📍 ${escapeHtml(projLabel(log.project))}</div></div>
      </div>`).join('');
  }
  if(supplierVisits.length){
    sections += supplierVisits.map(({supplier,job})=>`
      <div class="weekcal-row">
        <div class="weekcal-row-icon">🔧</div>
        <div class="weekcal-row-main"><b>${escapeHtml(supplier.name)}</b><div>${escapeHtml(job.type||'')} — 📍 ${escapeHtml(projLabel(job.project))}</div></div>
      </div>`).join('');
  }
  if(tasks.length){
    sections += tasks.map(t=>`
      <div class="weekcal-row">
        <div class="weekcal-row-icon">🗒️</div>
        <div class="weekcal-row-main"><b>${escapeHtml(t.text)}</b>${t.assignedTo ? `<div>مطلوب من: ${bdPersonName(t.assignedTo)}</div>` : ''}</div>
      </div>`).join('');
  }
  if(snagRows.length){
    sections += snagRows.map(({project,row})=>`
      <div class="weekcal-row">
        <div class="weekcal-row-icon">🏁</div>
        <div class="weekcal-row-main"><b>${escapeHtml(row.task||row.category||'')}</b><div>📁 ${escapeHtml(project.name)}</div></div>
      </div>`).join('');
  }

  return `<div class="weekcal-box ${isToday?'weekcal-today':''}">
    <div class="weekcal-box-head">
      <div>${dayName} <span style="opacity:0.6;font-weight:600;">— ${dateLabel}</span>${isToday?' <span class="weekcal-today-tag">النهاردة</span>':''}</div>
      ${totalCount ? `<span class="weekcal-count">${totalCount}</span>` : ''}
    </div>
    ${totalCount ? sections : '<div class="no-hist" style="padding:10px 0;">مفيش حاجة مجدولة</div>'}
  </div>`;
}
