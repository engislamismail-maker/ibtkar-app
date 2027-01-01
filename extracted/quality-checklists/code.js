/* ===== setAllTasksFilter ===== */
function setAllTasksFilter(filter){
  allTasksFilter = filter;
  document.querySelectorAll('#all-tasks-filter-toggle .cat-opt').forEach(el=>{
    el.classList.toggle('selected', el.dataset.filter===filter);
  });
  renderAllTasksList();
}


/* ===== addChecklistTemplateItem ===== */
async function addChecklistTemplateItem(){
  const trade = document.getElementById('cteTradeSelect').value;
  const phase = document.getElementById('cteNewPhase').value;
  const scope = document.getElementById('cteNewScope').value.trim() || 'عام';
  const text = document.getElementById('cteNewText').value.trim();
  if(!text){ showToast('اكتب نص البند'); return; }
  const arr = ensureTradeOverride(trade);
  arr.push([phase, scope, text]);
  document.getElementById('cteNewScope').value = '';
  document.getElementById('cteNewText').value = '';
  renderChecklistTemplateEditor();
  await saveState();
  showToast('اتضاف البند — أي تشيك ليست جديدة للتخصص ده هتستخدم القائمة المحدّثة');
}


/* ===== openChecklistTemplateEditor ===== */
function openChecklistTemplateEditor(){
  const sel = document.getElementById('cteTradeSelect');
  if(!sel.options.length){
    sel.innerHTML = CHECKLIST_TRADES.map(t=>`<option value="${escapeHtml(t)}">${SITE_CHECKLIST_TRADE_ICONS[t]||''} ${escapeHtml(t)}</option>`).join('');
  }
  renderChecklistTemplateEditor();
  document.getElementById('overlay-checklist-template-editor').classList.add('show');
}


/* ===== deleteTradeChecklist ===== */
async function deleteTradeChecklist(){
  const c = (state.siteChecklists||[]).find(x=>x.id===activeChecklistId);
  if(!c) return;
  if(!(await confirmDelete(`متأكد إنك عايز تحذف تشيك ليست "${c.trade}" من المشروع ده؟ تقدر ترجّعه من سلة المحذوفات خلال ${getTrashRetentionDays()} يوم.`))) return;
  moveToTrash('checklist', c.trade, c);
  state.siteChecklists = state.siteChecklists.filter(x=>x.id!==c.id);
  closeModal('overlay-checklist-detail');
  renderProjectChecklistsList();
  await saveState();
  showToast('اتحذف التخصص — تقدر ترجّعه من سلة المحذوفات');
}


/* ===== saveChecklistItemDetail ===== */
async function saveChecklistItemDetail(){
  const c = (state.siteChecklists||[]).find(x=>x.id===activeChecklistId);
  if(!c) return;
  const it = c.items[activeChecklistItemIndex];
  it.notes = document.getElementById('clItemNotes').value.trim();
  it.responsible = document.getElementById('clItemResponsible').value.trim();
  it.date = document.getElementById('clItemDate').value;
  closeModal('overlay-checklist-item-edit');
  renderChecklistDetail();
  await saveState();
  showToast('اتحفظت التفاصيل');
}


/* ===== openAddTradeChecklistPicker ===== */
function openAddTradeChecklistPicker(){
  const activeTrades = (state.siteChecklists||[]).filter(c=>c.projectId===activeProjectDashboardId).map(c=>c.trade);
  const available = CHECKLIST_TRADES.filter(t=>!activeTrades.includes(t));
  const wrap = document.getElementById('cl-trade-picker-list');
  wrap.innerHTML = available.length ? available.map(t=>`
    <div class="pd-row" style="cursor:pointer;" onclick="activateTradeChecklist('${t}')">
      <div class="pd-row-main"><div class="pd-row-title">${SITE_CHECKLIST_TRADE_ICONS[t]||'🏗️'} ${escapeHtml(t)}</div>
      <div class="pd-row-sub">${getChecklistTemplate(t).length} بند</div></div>
      <div>›</div>
    </div>`).join('') : '<div class="no-hist">كل التخصصات مفعّلة بالفعل للمشروع ده</div>';
  document.getElementById('overlay-add-trade-picker').classList.add('show');
}


/* ===== addSnagRow ===== */
async function addSnagRow(){
  const p = (state.projects || []).find(x=>x.id===activeProjectDashboardId);
  if(!p) return;
  p.snagList = p.snagList || [];
  p.snagList.push({ id: uid(), task: '', category: '', assignee: '', dueDate: '', done: false, createdAt: new Date().toISOString() });
  renderSnagList();
  await saveState();
}


/* ===== openSnagListModal ===== */
function openSnagListModal(){
  const p = (state.projects || []).find(x=>x.id===activeProjectDashboardId);
  if(!p) return;
  document.getElementById('snag-modal-project-name').textContent = p.name;
  renderSnagList();
  document.getElementById('overlay-snag-list').classList.add('show');
}


/* ===== activateTradeChecklist ===== */
async function activateTradeChecklist(trade){
  const template = getChecklistTemplate(trade);
  const items = template.map(row=>({ phase: row[0], scope: row[1], text: row[2], status:'pending', notes:'', responsible:'', date:'' }));
  const c = { id: uid(), projectId: activeProjectDashboardId, trade, items, createdAt: new Date().toISOString() };
  state.siteChecklists.push(c);
  closeModal('overlay-add-trade-picker');
  renderProjectChecklistsList();
  await saveState();
  showToast('اتفعّل تخصص ' + trade);
}


/* ===== renderHomeChecklistSummary ===== */
function renderHomeChecklistSummary(){
  const wrap = document.getElementById('home-checklist-summary');
  if(!wrap) return;
  const rows = [];
  (state.siteChecklists||[]).forEach(c=>{
    const cc = checklistCounts(c.items);
    if(cc.mismatch>0 || cc.pending>0){
      const p = (state.projects||[]).find(x=>x.id===c.projectId);
      if(!p) return;
      rows.push({ project: p, checklist: c, cc });
    }
  });
  if(!rows.length){
    wrap.innerHTML = '<div class="no-hist">مفيش بنود جودة محتاجة انتباه دلوقتي 🎉</div>';
    return;
  }
  rows.sort((a,b)=> b.cc.mismatch - a.cc.mismatch);
  wrap.innerHTML = rows.map(r=>`
    <div class="pd-row" style="cursor:pointer;" onclick="openProjectDashboard('${r.project.id}'); setTimeout(()=>{openProjectChecklists(); setTimeout(()=>openChecklistDetail('${r.checklist.id}'),50);},50);">
      <div class="pd-row-main">
        <div class="pd-row-title">${SITE_CHECKLIST_TRADE_ICONS[r.checklist.trade]||'🏗️'} ${escapeHtml(r.checklist.trade)} — ${escapeHtml(r.project.name)}</div>
        <div class="pd-row-sub">${r.cc.mismatch>0?`❌ ${r.cc.mismatch} غير مطابق`:''}${(r.cc.mismatch>0 && r.cc.pending>0)?' — ':''}${r.cc.pending>0?`⏳ ${r.cc.pending} لسه`:''}</div>
      </div>
      <div>›</div>
    </div>`).join('');
}


/* ===== openProjectChecklists ===== */
function openProjectChecklists(){
  const p = (state.projects || []).find(x=>x.id===activeProjectDashboardId);
  if(!p) return;
  document.getElementById('cl-project-name').textContent = p.name;
  renderProjectChecklistsList();
  document.getElementById('overlay-project-checklists').classList.add('show');
}


/* ===== getSnagRowsForDate ===== */
function getSnagRowsForDate(dateStr){
  const results = [];
  (state.projects||[]).forEach(p=>{
    (p.snagList||[]).forEach(row=>{
      if(!row.done && row.dueDate===dateStr) results.push({ project: p, row });
    });
  });
  return results;
}


/* ===== renderSnagList ===== */
function renderSnagList(){
  const p = (state.projects || []).find(x=>x.id===activeProjectDashboardId);
  if(!p) return;
  p.snagList = p.snagList || [];
  const workers = state.workers || [];
  const workerOptions = (currentAssignee) => '<option value="">-- محدش --</option>' +
    workers.map(w=>`<option value="${escapeHtml(w.name)}" ${w.name===currentAssignee ? 'selected' : ''}>${escapeHtml(w.name)}${w.role ? ' ('+escapeHtml(w.role)+')' : ''}</option>`).join('');

  const list = document.getElementById('pd-snag-list');
  if(p.snagList.length===0){
    list.innerHTML = '<div class="no-hist">مفيش ملاحظات — دوس "+ إضافة ملاحظة"</div>';
    return;
  }
  list.innerHTML = p.snagList.map(row=>`
    <div class="snag-row ${row.done ? 'done' : ''}">
      <input type="checkbox" class="snag-done-check" ${row.done ? 'checked' : ''} onchange="updateSnagRow('${row.id}','done',this.checked)" title="تم">
      <input type="text" class="snag-task" value="${escapeHtml(row.task)}" placeholder="إيه المطلوب؟ مثلاً: تنظيف السيراميك" onchange="updateSnagRow('${row.id}','task',this.value)">
      <input type="text" class="snag-category" value="${escapeHtml(row.category)}" placeholder="بند إيه؟" onchange="updateSnagRow('${row.id}','category',this.value)">
      <select class="snag-assignee" onchange="updateSnagRow('${row.id}','assignee',this.value)">${workerOptions(row.assignee)}</select>
      <input type="date" class="snag-duedate" value="${row.dueDate||''}" title="مفروض تتعمل إمتى؟" onchange="updateSnagRow('${row.id}','dueDate',this.value)">
      <button type="button" class="snag-del" onclick="deleteSnagRow('${row.id}')">✕</button>
    </div>
  `).join('');
}


/* ===== updateSnagRow ===== */
async function updateSnagRow(rowId, field, value){
  const p = (state.projects || []).find(x=>x.id===activeProjectDashboardId);
  if(!p) return;
  const row = (p.snagList || []).find(r=>r.id===rowId);
  if(!row) return;
  row[field] = value;
  if(field==='done'){
    renderSnagList(); // re-render just to apply the strikethrough style
  }
  await saveState();
}


/* ===== deleteSnagRow ===== */
async function deleteSnagRow(rowId){
  const p = (state.projects || []).find(x=>x.id===activeProjectDashboardId);
  if(!p) return;
  p.snagList = (p.snagList || []).filter(r=>r.id!==rowId);
  renderSnagList();
  await saveState();
}


/* ===== activeChecklistId ===== */
let activeChecklistId = null;


/* ===== activeChecklistItemIndex ===== */
let activeChecklistItemIndex = null;


/* ===== renderProjectChecklistsList ===== */
function renderProjectChecklistsList(){
  const list = (state.siteChecklists||[]).filter(c=>c.projectId===activeProjectDashboardId);
  const wrap = document.getElementById('cl-trades-list');
  if(!list.length){
    wrap.innerHTML = '<div class="no-hist">لسه مفيش تخصصات مفعّلة للمشروع ده — دوس "+ إضافة تخصص"</div>';
    return;
  }
  wrap.innerHTML = list.map(c=>{
    const cc = checklistCounts(c.items);
    const pctMatch = cc.total ? (cc.match/cc.total*100) : 0;
    const pctMismatch = cc.total ? (cc.mismatch/cc.total*100) : 0;
    const pctNa = cc.total ? (cc.na/cc.total*100) : 0;
    return `<div class="cl-trade-card" onclick="openChecklistDetail('${c.id}')">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <div style="font-weight:900;font-size:14px;">${SITE_CHECKLIST_TRADE_ICONS[c.trade]||'🏗️'} ${escapeHtml(c.trade)}</div>
        <div style="font-size:11.5px;color:var(--muted,#8C8177);">${cc.match} مطابق / ${cc.mismatch} غير مطابق / ${cc.pending} لسه</div>
      </div>
      <div class="cl-progress-bar">
        <span style="width:${pctMatch}%;background:#6E8B74;"></span>
        <span style="width:${pctMismatch}%;background:#C2547A;"></span>
        <span style="width:${pctNa}%;background:#D9D2C6;"></span>
      </div>
    </div>`;
  }).join('');
}


/* ===== checklistItemsByPhase ===== */
function checklistItemsByPhase(items){
  const grouped = {};
  CHECKLIST_PHASE_ORDER.forEach(p=>{ grouped[p] = []; });
  items.forEach((it,idx)=>{ (grouped[it.phase] = grouped[it.phase]||[]).push(idx); });
  return grouped;
}


/* ===== openChecklistDetail ===== */
function openChecklistDetail(id){
  activeChecklistId = id;
  const c = (state.siteChecklists||[]).find(x=>x.id===id);
  if(!c) return;
  document.getElementById('cl-detail-title').textContent = `${SITE_CHECKLIST_TRADE_ICONS[c.trade]||'🏗️'} ${c.trade}`;
  renderChecklistDetail();
  document.getElementById('overlay-checklist-detail').classList.add('show');
}


/* ===== renderChecklistDetail ===== */
function renderChecklistDetail(){
  const c = (state.siteChecklists||[]).find(x=>x.id===activeChecklistId);
  if(!c) return;
  const cc = checklistCounts(c.items);
  document.getElementById('cl-detail-summary').innerHTML = `
    <div class="stats" style="margin:0;">
      <div class="stat"><b style="color:#6E8B74;">${cc.match}</b><span>مطابق</span></div>
      <div class="stat"><b style="color:#C2547A;">${cc.mismatch}</b><span>غير مطابق</span></div>
      <div class="stat"><b>${cc.pending}</b><span>لسه</span></div>
      <div class="stat"><b>${cc.na}</b><span>لا ينطبق</span></div>
    </div>`;
  const grouped = checklistItemsByPhase(c.items);
  let html = '';
  CHECKLIST_PHASE_ORDER.forEach(phase=>{
    const idxs = grouped[phase]||[];
    if(!idxs.length) return;
    html += `<div class="sub" style="margin-top:16px;">${CHECKLIST_PHASE_LABEL[phase]}</div>`;
    idxs.forEach(idx=>{
      const it = c.items[idx];
      const cardCls = it.status==='match' ? 'cl-item-match' : (it.status==='mismatch' ? 'cl-item-mismatch' : '');
      const isChecked = it.status==='match';
      html += `<div class="cl-item-card ${cardCls}">
        <div style="display:flex;gap:10px;align-items:flex-start;">
          <div class="cl-quick-check ${isChecked?'checked':''}" onclick="toggleChecklistItemQuick(${idx})">✓</div>
          <div style="flex:1;">
            <div style="font-size:11px;opacity:0.6;font-weight:700;">${escapeHtml(it.scope)}</div>
            <div style="font-size:13px;font-weight:700;margin-top:2px;">${escapeHtml(it.text)}</div>
            ${it.notes ? `<div style="font-size:11.5px;margin-top:4px;color:var(--muted,#8C8177);">📝 ${escapeHtml(it.notes)}</div>` : ''}
            ${(it.responsible||it.date) ? `<div style="font-size:11px;margin-top:2px;color:var(--muted,#8C8177);">${it.responsible?escapeHtml(it.responsible):''}${(it.responsible&&it.date)?' — ':''}${it.date?fmtDateArabic(it.date):''}</div>` : ''}
          </div>
          <button type="button" style="background:none;border:none;font-size:14px;cursor:pointer;opacity:0.5;" onclick="openChecklistItemEditForm(${idx})">✏️</button>
        </div>
        ${!isChecked ? `<div style="margin-top:8px;">
          <button type="button" class="cl-status-btn ${CHECKLIST_STATUS_CLASS[it.status||'pending']}" onclick="cycleChecklistItemStatus(${idx})">${CHECKLIST_STATUS_LABEL[it.status||'pending']}</button>
        </div>` : ''}
      </div>`;
    });
  });
  document.getElementById('cl-detail-items').innerHTML = html;
}


/* ===== cycleChecklistItemStatus ===== */
async function cycleChecklistItemStatus(idx){
  const c = (state.siteChecklists||[]).find(x=>x.id===activeChecklistId);
  if(!c) return;
  const cur = c.items[idx].status || 'pending';
  const nextIdx = (CHECKLIST_STATUS_ORDER.indexOf(cur)+1) % CHECKLIST_STATUS_ORDER.length;
  c.items[idx].status = CHECKLIST_STATUS_ORDER[nextIdx];
  renderChecklistDetail();
  renderProjectChecklistsList();
  await saveState();
}


/* ===== toggleChecklistItemQuick ===== */
async function toggleChecklistItemQuick(idx){
  const c = (state.siteChecklists||[]).find(x=>x.id===activeChecklistId);
  if(!c) return;
  const it = c.items[idx];
  it.status = (it.status==='match') ? 'pending' : 'match';
  renderChecklistDetail();
  renderProjectChecklistsList();
  await saveState();
}


/* ===== openChecklistItemEditForm ===== */
function openChecklistItemEditForm(idx){
  activeChecklistItemIndex = idx;
  const c = (state.siteChecklists||[]).find(x=>x.id===activeChecklistId);
  if(!c) return;
  const it = c.items[idx];
  document.getElementById('cl-edit-item-text').textContent = it.text;
  document.getElementById('clItemNotes').value = it.notes||'';
  document.getElementById('clItemResponsible').value = it.responsible||'';
  document.getElementById('clItemDate').value = it.date||'';
  document.getElementById('overlay-checklist-item-edit').classList.add('show');
}


/* ===== renderChecklistTemplateEditor ===== */
function renderChecklistTemplateEditor(){
  const trade = document.getElementById('cteTradeSelect').value || CHECKLIST_TRADES[0];
  document.getElementById('cteTradeSelect').value = trade;
  const items = getChecklistTemplate(trade);
  const wrap = document.getElementById('cte-items-list');
  wrap.innerHTML = items.length ? items.map((row,idx)=>`
    <div class="pd-row">
      <div class="pd-row-main">
        <div class="pd-row-sub">${CHECKLIST_PHASE_LABEL[row[0]]||row[0]} — ${escapeHtml(row[1])}</div>
        <div class="pd-row-title" style="font-size:12.5px;">${escapeHtml(row[2])}</div>
      </div>
      <button type="button" class="qe-row-del" onclick="deleteChecklistTemplateItem('${trade.replace(/'/g,"\\'")}', ${idx})">✕</button>
    </div>`).join('') : '<div class="no-hist">مفيش بنود لسه</div>';
}


/* ===== ensureTradeOverride ===== */
function ensureTradeOverride(trade){
  if(!state.checklistTemplateOverrides[trade]){
    state.checklistTemplateOverrides[trade] = getChecklistTemplate(trade).map(row=>[...row]);
  }
  return state.checklistTemplateOverrides[trade];
}


/* ===== deleteChecklistTemplateItem ===== */
async function deleteChecklistTemplateItem(trade, idx){
  const arr = ensureTradeOverride(trade);
  arr.splice(idx,1);
  renderChecklistTemplateEditor();
  await saveState();
  showToast('اتحذف البند من القائمة الأساسية');
}


/* ===== SITE_CHECKLIST_TEMPLATES_DEFAULT ===== */
const SITE_CHECKLIST_TEMPLATES_DEFAULT = {"تكسير": [["tools", "عام", "شاكوش هدم (هيلتي) بسنون سليمة وغير مستهلكة"], ["tools", "عام", "صاروخ باسطوانة قطع خرسانة جديدة"], ["tools", "كور", "ماكينة كور دريل + ريش بالأقطار المطلوبة"], ["tools", "عام", "كمبروسر / شاكوش هوائي عند الحاجة"], ["tools", "عام", "عربة نقل مخلفات + شكاير بالكمية الكافية"], ["tools", "عام", "شادر ونايلون لتغطية وحماية التشطيبات القائمة"], ["tools", "عام", "خرطوم مياه أو شفاط أتربة لتقليل الغبار"], ["tools", "عام", "كشاف إضاءة محمول + وصلة كهرباء آمنة"], ["tools", "عام", "طفاية حريق في متناول اليد"], ["tools", "عام", "مهمات السلامة: خوذة، نظارة، كمامة، واقي أذن، حذاء أمان"], ["agreement", "عام", "اعتماد مخطط التكسير والعناصر المطلوب إزالتها مع المهندس"], ["agreement", "خرسانات", "التأكد أن الحوائط/العناصر المراد هدمها غير حاملة بموافقة مهندس إنشائي"], ["agreement", "عام", "فصل الكهرباء والمياه عن منطقة العمل قبل البدء"], ["agreement", "كور", "تحديد أماكن وأقطار الكور ومطابقتها مع مسارات الكهرباء والصحي"], ["agreement", "عام", "استخراج تصريح العمل من إدارة المبنى/الكومباوند والالتزام بمواعيد الضوضاء"], ["agreement", "عام", "الاتفاق على مسار نقل المخلفات ومكان تجميعها ومواعيد الرفع"], ["agreement", "عام", "حماية الأرضيات والأبواب والتشطيبات القائمة قبل البدء"], ["monitoring", "مباني", "الالتزام بحدود التكسير المعتمدة بدون أي تعدٍ على عناصر أخرى"], ["monitoring", "خرسانات", "عدم قطع أي حديد تسليح إلا بموافقة إنشائية مكتوبة"], ["monitoring", "كور", "مطابقة أماكن وأقطار الكور للمخطط قبل الحفر مباشرة"], ["monitoring", "كور", "استخدام الكور المبلل بالمياه لتقليل الأتربة وحماية الريشة"], ["monitoring", "عام", "متابعة عدم ظهور شروخ في الحوائط أو الأسقف المجاورة"], ["monitoring", "عام", "رش المياه/شفط الأتربة أثناء العمل باستمرار"], ["monitoring", "عام", "رفع المخلفات أول بأول وعدم تكديسها بأحمال زائدة على البلاطة"], ["monitoring", "عام", "التأكد من عدم تلف أي مواسير أو كابلات مدفونة أثناء العمل"], ["handover", "عام", "مطابقة الفتحات والأبعاد النهائية للمخطط المعتمد"], ["handover", "عام", "فحص عدم وجود شروخ أو أضرار في العناصر المجاورة"], ["handover", "عام", "ترميم حواف الفتحات وتجهيزها للمرحلة التالية"], ["handover", "عام", "نظافة الموقع بالكامل من المخلفات والأتربة"], ["handover", "عام", "توقيع محضر استلام من العميل / المشرف"]], "سباكة": [["tools", "عام", "ماكينة لحام مواسير PPR (كاوية) بجميع الرؤوس والمقاسات"], ["tools", "عام", "مفتاح بلدي + مفاتيح مواسير (زرادية) بمقاسات مختلفة"], ["tools", "عام", "مفتاح إنجليزي وطقم مفاتيح ربط للمحابس والقطع الصحية"], ["tools", "عام", "قطاعة مواسير (مقص PPR) حادة وسليمة"], ["tools", "عام", "صاروخ باسطوانة قطع جديدة لمواسير الصرف"], ["tools", "عام", "طلمبة اختبار ضغط (Pressure Test Pump) بجهاز قياس سليم"], ["tools", "عام", "دريل + بنط لتثبيت الحوامل والمواسير"], ["tools", "عام", "ميزان مياه / ميزان ليزر لضبط الميول والارتفاعات"], ["tools", "عام", "شريط تفلون + خيط لحام + مواد لصق مواسير"], ["tools", "عام", "مهمات السلامة: قفازات، نظارة واقية، حذاء أمان"], ["agreement", "عام", "مراجعة مخطط التغذية والصرف بالكامل مع الفني"], ["agreement", "عام", "الاتفاق على نوع المواسير ودرجة الضغط (PN) والمقاسات المعتمدة"], ["agreement", "تأسيس", "تحديد أماكن نقاط التغذية والصرف لكل وحدة صحية ومطبخ"], ["agreement", "تأسيس", "الاتفاق على ميول خطوط الصرف المطلوبة قبل الدفن"], ["agreement", "عزل", "الاتفاق على نوع العزل المائي للحمامات والمطابخ والبلكونات"], ["agreement", "شبكات", "تحديد أماكن محابس التحكم لكل منطقة لسهولة الصيانة"], ["agreement", "ري", "تحديد مسار شبكة الري ومصدر التغذية ومكان التايمر"], ["agreement", "تكييفات", "تحديد نقاط صرف التكييفات ومسارها ومخرجها النهائي"], ["monitoring", "تأسيس", "اختبار ضغط لخطوط التغذية قبل الدفن وتسجيل القراءة بالتاريخ"], ["monitoring", "تأسيس", "التأكد من ميول خطوط الصرف فعليًا بالميزان قبل التغطية"], ["monitoring", "تأسيس", "تثبيت المواسير جيدًا وعدم ملامستها لخطوط الكهرباء"], ["monitoring", "عزل", "تنفيذ العزل المائي بعد اختبار الضغط وقبل التبليط"], ["monitoring", "عزل", "اختبار الغمر (48 ساعة) بعد العزل وتوثيقه بالصور"], ["monitoring", "شبكات", "تركيب محابس التحكم في أماكن يسهل الوصول إليها للصيانة"], ["monitoring", "ري", "توزيع النقاطات/الرشاشات ومطابقتها لمخطط اللاند سكيب"], ["monitoring", "تكييفات", "ميول خط صرف التكييف سليمة وبدون انحناءات تحبس المياه"], ["monitoring", "تشطيب", "مطابقة ارتفاعات ومناسيب نقاط الخروج للقطع الصحية المعتمدة"], ["handover", "عام", "اختبار تشغيلي لجميع نقاط المياه (تغذية وصرف)"], ["handover", "عام", "التأكد من عدم وجود تسريب بعد التشغيل الفعلي"], ["handover", "عام", "فحص ضغط المياه عند جميع الحنفيات ونقاط الاستخدام"], ["handover", "تشطيب", "تركيب جميع القطع الصحية ومطابقتها للمواصفة المعتمدة"], ["handover", "ري", "تشغيل شبكة الري بالكامل وضبط التايمر وتسليمه للعميل"], ["handover", "تكييفات", "اختبار تصريف مياه التكييفات فعليًا بصب المياه"], ["handover", "عام", "نظافة الموقع من مخلفات أعمال السباكة"], ["handover", "عام", "توقيع محضر استلام من العميل / المشرف"]], "كهرباء": [["tools", "عام", "أفوميتر / تستر لقياس واختبار الجهد والاستمرارية"], ["tools", "عام", "سلم ألومنيوم بارتفاع مناسب وسليم وآمن"], ["tools", "عام", "دريل + بنط خرسانة بمقاسات مختلفة"], ["tools", "عام", "ماكينة تكسير (هيلتي) + صاروخ باسطوانة جديدة لمسارات المواسير"], ["tools", "عام", "طقم مفكات معزولة وكماشة وقطاعة أسلاك"], ["tools", "تأسيس", "سلك سحب (خرطوم سحب الأسلاك) بطول كافٍ"], ["tools", "عام", "ميزان مياه / ميزان ليزر لضبط ارتفاعات المخارج والمفاتيح"], ["tools", "شبكات", "كريمبر + جهاز اختبار شبكة (Cable Tester)"], ["tools", "عام", "شريط عزل + وصلات (كلبسات) بجودة معتمدة"], ["tools", "عام", "مهمات السلامة: خوذة، قفازات عازلة، نظارة واقية، حذاء أمان"], ["agreement", "عام", "مراجعة المخطط الكهربائي المعتمد مع الفني قبل البدء"], ["agreement", "عام", "تحديد أماكن اللوحات الكهربائية ومصادر التغذية الرئيسية"], ["agreement", "عام", "الاتفاق على نوع الأسلاك (نحاس خالص) ومقاساتها لكل دائرة"], ["agreement", "تشطيب", "تحديد عدد المخارج والمفاتيح لكل غرفة واعتمادها مع العميل"], ["agreement", "عام", "التأكد من كفاية سعة اللوحة الرئيسية للأحمال المطلوبة"], ["agreement", "صوتيات", "تحديد أماكن السماعات ومسارات كابلاتها المستقلة عن الكهرباء"], ["agreement", "إنترنت", "تحديد مكان الراوتر/الرَك وعدد نقاط الشبكة ونوع الكابل (Cat6)"], ["agreement", "عام", "الاتفاق على الجدول الزمني لمرحلة التأسيس"], ["monitoring", "تأسيس", "مطابقة مسارات المواسير والتمديدات مع المخطط المعتمد"], ["monitoring", "تأسيس", "التأكد من عمق تمديد المواسير داخل الحوائط ومطابقتها للكود"], ["monitoring", "عام", "فحص نقاط التأريض (Grounding) في جميع النقاط"], ["monitoring", "عام", "التأكد من عدم تقاطع خطوط الكهرباء مع خطوط السباكة"], ["monitoring", "تشطيب", "مطابقة أماكن المخارج والمفاتيح مع الارتفاعات المعتمدة"], ["monitoring", "عام", "فحص عزل الوصلات وتغليفها بشكل سليم"], ["monitoring", "شبكات", "ترقيم وتوصيف كل الدوائر داخل اللوحة (Labeling)"], ["monitoring", "صوتيات", "كابلات الصوتيات في مواسير مستقلة بعيدًا عن كابلات القوى"], ["monitoring", "إنترنت", "اختبار كل نقطة شبكة بجهاز الاختبار قبل تقفيل الأسقف"], ["handover", "عام", "تشغيل تجريبي لكل الدوائر والتأكد من عملها"], ["handover", "عام", "فحص جميع المخارج بجهاز اختبار (Tester)"], ["handover", "عام", "التأكد من تركيب غطاء اللوحة الكهربائية وتوصيفها"], ["handover", "عام", "فحص القواطع (Breakers) ومطابقتها للحمل الفعلي"], ["handover", "صوتيات", "اختبار تشغيل السماعات وضبط توزيع الصوت"], ["handover", "إنترنت", "اختبار سرعة واستقرار كل نقطة إنترنت"], ["handover", "عام", "نظافة الموقع من مخلفات التمديدات الكهربائية"], ["handover", "عام", "توقيع محضر استلام من العميل / المشرف"]], "محارة": [["tools", "عام", "قدة ألومنيوم بأطوال مختلفة (2م / 3م) مستقيمة وسليمة"], ["tools", "عام", "ميزان مياه + ميزان خيط (شاقول) + ميزان ليزر"], ["tools", "عام", "مسطرين وقصعة وخشونة وأدوات التشطيب"], ["tools", "عام", "خلاط مونة أو عربة خلط + أدوات نقل"], ["tools", "عام", "خيط علام لضبط البؤج والأوتار"], ["tools", "أسقف", "سقالة ثابتة وآمنة بارتفاع مناسب"], ["tools", "عام", "خرطوم مياه لترطيب الحوائط والمعالجة"], ["tools", "عام", "شبك ممدد للمواسير ومناطق التقاء المواد المختلفة"], ["tools", "عام", "مهمات السلامة: قفازات، نظارة، حذاء أمان"], ["agreement", "عام", "اعتماد مناسيب التشطيب النهائية لكل الغرف"], ["agreement", "عام", "الاتفاق على نسب خلط الرمل والأسمنت ونوع الرمل"], ["agreement", "مصيص", "الاتفاق على نوع البياض (أسمنتي / جبس) لكل منطقة"], ["agreement", "عام", "عمل البؤج والأوتار واعتمادها من المشرف قبل البدء"], ["agreement", "عام", "التأكد من انتهاء التمديدات الكهربائية والصحية بالكامل"], ["agreement", "عام", "تركيب شبك على مواسير التأسيس ومناطق التقاء الطوب بالخرسانة"], ["agreement", "صب", "الاتفاق على سمك الصبة ومنسوبها ونوع المونة"], ["monitoring", "أسقف", "فحص استواء وأفقية السقف بالقدة أول بأول"], ["monitoring", "أرضيات", "ضبط مناسيب وميول أرضيات الحمامات والبلكونات نحو التصريف"], ["monitoring", "مصيص", "نعومة السطح وخلوه من الحفر والموجات"], ["monitoring", "صب", "سمك الصبة مطابق للمنسوب المعتمد بدون زيادة أو نقص"], ["monitoring", "عام", "ترطيب الحوائط قبل وأثناء المحارة"], ["monitoring", "عام", "ضبط أركان الحوائط على زاوية 90 درجة"], ["monitoring", "عام", "سمك المحارة في الحدود المعتمدة وعدم زيادته بشكل مفرط"], ["monitoring", "عام", "المعالجة برش المياه بعد المحارة للمدة الكافية"], ["handover", "عام", "فحص الاستواء بالقدة في كل الحوائط (الانحراف داخل الحد المسموح)"], ["handover", "عام", "التأكد من الزوايا القائمة في كل الغرف"], ["handover", "عام", "عدم وجود شروخ أو طرقعة (فراغات) عند الطرق الخفيف"], ["handover", "عام", "مطابقة المناسيب النهائية للمخطط المعتمد"], ["handover", "عام", "نظافة الموقع من مخلفات المحارة"], ["handover", "عام", "توقيع محضر استلام من العميل / المشرف"]], "نقاشة": [["tools", "عام", "رولات وفرش نظيفة بمقاسات مختلفة وغير مستعملة بلون آخر"], ["tools", "تشطيب", "ماكينة رش دهان + كمبروسر (في حالة الرش) بحالة سليمة"], ["tools", "عام", "سقالة أو سلم مناسب لارتفاع الحوائط والأسقف"], ["tools", "تأسيس", "طقم سكاكين معجون بمقاسات مختلفة"], ["tools", "تأسيس", "صنفرة كهربائية + ورق صنفرة بدرجات نعومة مختلفة"], ["tools", "عام", "شريط لاصق للحماية (Masking Tape) لا يترك أثرًا"], ["tools", "عام", "شادر / نايلون لتغطية الأرضيات والتشطيبات المجاورة"], ["tools", "فيوتك", "أدوات الفيوتك: سباتيولا، إسفنج، فرش تأثيرات"], ["tools", "ورق حائط", "شفرة قطع حادة، رول ضغط، فرشاة تنعيم، شاقول، غراء معتمد"], ["tools", "عام", "كشاف إضاءة قوي لفحص استواء السطح أثناء العمل"], ["tools", "عام", "مهمات السلامة: كمامة، نظارة واقية، قفازات، أوفرول"], ["agreement", "عام", "اعتماد كود الألوان (Color Code) النهائي مع العميل كتابيًا"], ["agreement", "عام", "الاتفاق على نوع الدهان (مطفي/نصف لامع) والماركة وعدد الأوجه"], ["agreement", "عام", "تنفيذ عينة (Sample) على الحائط واعتمادها قبل التعميم"], ["agreement", "تأسيس", "التأكد من جفاف وجاهزية الحوائط قبل بدء المعجون"], ["agreement", "فيوتك", "اعتماد نوع الفيوتك والتأثير المطلوب بعينة على الطبيعة"], ["agreement", "ورق حائط", "تأكيد الكمية ورقم التشغيلة (Batch) موحد لكل اللفات"], ["monitoring", "تأسيس", "تنفيذ السيلر/البطانة قبل المعجون"], ["monitoring", "تأسيس", "معجون على وجهين على الأقل مع صنفرة بينهما"], ["monitoring", "تشطيب", "التزام الفني بعدد الأوجه المتفق عليه"], ["monitoring", "تشطيب", "متابعة تطابق اللون المنفذ مع الكود المعتمد"], ["monitoring", "فيوتك", "تطابق التأثير مع العينة المعتمدة على كل الحوائط"], ["monitoring", "ورق حائط", "ضبط استقامة أول لفة بالشاقول قبل الاستمرار"], ["monitoring", "ورق حائط", "مطابقة الرسمة (Pattern Match) عند كل وصلة"], ["monitoring", "ورق حائط", "عدم وجود فقاعات هواء أو حواف مرتفعة"], ["monitoring", "عام", "التأكد من تغطية وحماية الأرضيات والتشطيبات المجاورة باستمرار"], ["handover", "عام", "فحص استواء ونعومة الحوائط بصريًا وبالإضاءة الجانبية"], ["handover", "عام", "خلو الأسطح من فقاعات أو خطوط الفرشاة أو اختلاف اللمعة"], ["handover", "عام", "مطابقة اللون النهائي مع الكود المعتمد في كل الغرف"], ["handover", "ورق حائط", "وصلات ورق الحائط غير ظاهرة والحواف مثبتة جيدًا"], ["handover", "عام", "نظافة الموقع من بقع الدهان وإزالة الشرائط اللاصقة"], ["handover", "عام", "توقيع محضر استلام من العميل / المشرف"]], "جبس بورد": [["tools", "عام", "ميزان ليزر (خطوط أفقية ورأسية) لضبط المناسيب"], ["tools", "عام", "مفك كهربائي سريع (Screw Gun) مخصص للجبس"], ["tools", "عام", "قصافة / مقص قطع قطاعات الأستيل"], ["tools", "عام", "دريل + بنط لتثبيت التعليق في الخرسانة"], ["tools", "عام", "خيط علام (خيط أزرق) لضبط الخطوط"], ["tools", "أسقف", "سقالة أو سلم مناسب لارتفاع السقف"], ["tools", "عام", "منشار جبس (Keyhole Saw) لفتحات الإضاءة والتكييف"], ["tools", "عام", "طقم سكاكين معجون + صنفرة بعصا طويلة"], ["tools", "عام", "شرائط الفواصل (تيب) + معجون معتمد بالكمية الكافية"], ["tools", "عام", "مهمات السلامة: كمامة، نظارة واقية، خوذة، قفازات"], ["agreement", "عام", "اعتماد مخطط الأسقف (المستويات والفروقات) مع الفني"], ["agreement", "عام", "الاتفاق على نوع اللوح (عادي/مقاوم رطوبة/مقاوم حريق) لكل منطقة"], ["agreement", "عام", "الاتفاق على المسافات بين القطاعات المعدنية ونوعها وسمكها"], ["agreement", "أسقف", "تحديد أماكن الإضاءة المخفية والسبوتات على المخطط"], ["agreement", "عام", "التأكد من انتهاء تمديدات الكهرباء والتكييف قبل التقفيل"], ["agreement", "مراموكس", "تحديد المناطق الرطبة التي تستلزم ألواح مراموكس ومواد تثبيت مقاومة للمياه"], ["monitoring", "أسقف", "فحص استواء الهيكل المعدني ومسافات التعليق قبل التركيب"], ["monitoring", "أسقف", "مطابقة الفروقات والمستويات للمخطط المعتمد"], ["monitoring", "حوائط", "رأسية القطاعات ومطابقة المسافات بينها (40 / 60 سم)"], ["monitoring", "حوائط", "حشو الصوف العازل (صوتي/حراري) إن كان مطلوبًا قبل التقفيل"], ["monitoring", "مراموكس", "استخدام مسامير ومواد تثبيت مقاومة للصدأ والمياه"], ["monitoring", "مراموكس", "معالجة الوصلات بشريط مقاوم للمياه قبل تركيب السيراميك"], ["monitoring", "عام", "تثبيت تقويات (خشب/معدن) في أماكن تعليق الأثقال والشاشات"], ["monitoring", "عام", "ترك فتحات صيانة (Access Panel) في الأماكن اللازمة"], ["monitoring", "عام", "مراجعة أماكن فتحات الإضاءة والتكييف قبل التقفيل النهائي"], ["handover", "عام", "فحص استواء السقف والحوائط بصريًا وبالميزان"], ["handover", "عام", "خلو الأسطح من الشروخ أو الفواصل الظاهرة"], ["handover", "عام", "مطابقة فتحات الإضاءة والتكييف وتشغيلها"], ["handover", "عام", "التأكد من عمل فتحات الصيانة وسهولة فتحها"], ["handover", "عام", "نظافة الموقع من مخلفات الجبس"], ["handover", "عام", "توقيع محضر استلام من العميل / المشرف"]], "تهوية وتكييف": [["tools", "عام", "ماكينة تفريغ هواء (Vacuum Pump) سليمة وشغالة"], ["tools", "عام", "مانيفولد جيج (ساعات قياس الضغط) مضبوط"], ["tools", "تأسيس", "طقم توسيع نحاس (Flaring Tool) + قطاعة مواسير نحاس"], ["tools", "عام", "كاشف تسريب الفريون أو محلول اختبار"], ["tools", "عام", "دريل + بنطة كور لعمل فتحات مرور المواسير"], ["tools", "عام", "كلامب ميتر لقياس شدة التيار أثناء التشغيل"], ["tools", "عام", "ميزان مياه لضبط استواء الوحدات وميول التصريف"], ["tools", "عام", "سلم أو سقالة مناسبة لارتفاع التركيب"], ["tools", "عام", "عزل حراري للمواسير + شرائط تغليف بجودة معتمدة"], ["tools", "عام", "مهمات السلامة: قفازات، نظارة، حزام أمان عند العمل على ارتفاع"], ["agreement", "عام", "مراجعة الحمل الحراري (Cooling Load) المطلوب لكل غرفة"], ["agreement", "عام", "اعتماد نوع الوحدات وقدرتها مع العميل"], ["agreement", "تأسيس", "تحديد أماكن الوحدات الداخلية والخارجية ومسارات المواسير"], ["agreement", "كونسيلد", "اعتماد مسارات ومقاسات الدكت وأماكن مخارج الهواء (Grilles)"], ["agreement", "عام", "التأكد من توفر مسار تصريف مناسب للمياه المتكاثفة"], ["agreement", "شفاطات", "تحديد أماكن الشفاطات وقدرتها ومخرج الهواء للخارج"], ["agreement", "عام", "التأكد من جاهزية نقاط الكهرباء المستقلة لكل وحدة"], ["monitoring", "تأسيس", "عزل مواسير النحاس بالكامل بدون أي جزء مكشوف"], ["monitoring", "تأسيس", "اختبار ضغط بالنيتروجين للمواسير قبل التقفيل وتسجيل القراءة"], ["monitoring", "كونسيلد", "مطابقة مقاسات ومناسيب الدكت وعزله من الخارج"], ["monitoring", "كونسيلد", "توفير فتحة صيانة (Access) أمام الوحدة والفلتر"], ["monitoring", "سبليت", "استواء الوحدة الداخلية وميول خط التصريف الصحيح"], ["monitoring", "شفاطات", "خروج هواء الشفاط للخارج فعليًا وليس داخل السقف المستعار"], ["monitoring", "شفاطات", "وجود صمام عدم رجوع (Non-return) لمنع ارتداد الهواء والروائح"], ["monitoring", "عام", "تثبيت الوحدة الخارجية على قواعد مانعة للاهتزاز وبتهوية كافية"], ["handover", "عام", "تشغيل تجريبي لجميع الوحدات وقياس فرق درجة الحرارة"], ["handover", "عام", "فحص عدم وجود تسريب فريون أو مياه"], ["handover", "عام", "قياس مستوى الصوت والاهتزاز أثناء التشغيل"], ["handover", "كونسيلد", "موازنة الهواء على جميع المخارج والتأكد من كفاية التوزيع"], ["handover", "شفاطات", "اختبار قوة سحب الشفاطات فعليًا"], ["handover", "عام", "نظافة الوحدات والموقع + تسليم الريموتات والكتالوجات"], ["handover", "عام", "توقيع محضر استلام من العميل / المشرف"]], "أخشاب": [["tools", "عام", "منشار دائري بسلاح قطع جديد ونظيف"], ["tools", "عام", "راوتر + بنط تشكيل الحواف"], ["tools", "عام", "دريل + مفك كهربائي مشحون وسليم"], ["tools", "عام", "مسدس مسامير / دباسة هوائية مع الكمبروسر"], ["tools", "عام", "ميزان مياه + ميزان ليزر + كوس ومتر قياس دقيق"], ["tools", "عام", "صنفرة كهربائية بورق صنفرة بدرجات مختلفة"], ["tools", "عام", "كلامبات (مشابك تثبيت) بأعداد كافية"], ["tools", "أبواب", "طقم مفصلات وكوالين معتمد بالكميات المطلوبة"], ["tools", "أرضيات", "فوم عازل + قواطع تمدد + منشار قطع دقيق"], ["tools", "عام", "مهمات السلامة: نظارة، كمامة، قفازات، واقي أذن"], ["agreement", "عام", "اعتماد الرسومات التنفيذية (Shop Drawings) والمقاسات على الطبيعة"], ["agreement", "عام", "الاتفاق على نوع الخشب والتشطيب النهائي بعينة معتمدة"], ["agreement", "عام", "التأكد من معالجة الخشب ضد الرطوبة والحشرات"], ["agreement", "أبواب", "اعتماد اتجاه فتح كل باب ونوع الكالون والمفصلات"], ["agreement", "أرضيات", "تحديد اتجاه التركيب والتأكد من استواء الأرضية تحته"], ["agreement", "برجولات", "اعتماد نوع الخشب المقاوم للعوامل الجوية وطريقة التثبيت"], ["monitoring", "أبواب", "رأسية الحلق وضبط الخلوص (Clearance) وسلاسة الفتح"], ["monitoring", "تجاليد", "استواء الهيكل خلف التجليد وترك تهوية مناسبة"], ["monitoring", "سلالم", "ثبات الدرجات وتساوي ارتفاع القائمة وعمق النائمة"], ["monitoring", "برجولات", "معالجة الخشب ضد العوامل الجوية وتثبيت آمن يقاوم الرياح"], ["monitoring", "أرضيات", "تركيب طبقة العزل/الفوم أسفل الأرضية بالكامل"], ["monitoring", "أرضيات", "ترك فراغ تمدد كافٍ عند الحوائط والأعمدة"], ["monitoring", "عام", "فحص جودة تشطيب الحواف والدهان/الفينير أول بأول"], ["handover", "أبواب", "فتح وغلق كل الأبواب والتأكد من سلاسة الحركة وعدم الاحتكاك"], ["handover", "عام", "خلو الأسطح من الخدوش أو العيوب"], ["handover", "عام", "مطابقة اللون والتشطيب النهائي مع العينة المعتمدة"], ["handover", "سلالم", "عدم وجود صرير أو حركة في الدرجات أو الدرابزين"], ["handover", "أرضيات", "عدم وجود ارتفاعات أو صرير عند المشي"], ["handover", "عام", "نظافة الموقع من مخلفات النجارة + توقيع محضر استلام"]], "زجاج": [["tools", "عام", "كؤوس شفط (Suction Cups) سليمة بحمولة مناسبة"], ["tools", "عام", "قطاعة زجاج + أدوات معالجة الحواف"], ["tools", "عام", "ميزان ليزر + شاقول لضبط الرأسية"], ["tools", "عام", "دريل + بنط زجاج/سيراميك"], ["tools", "عام", "مسدس سيليكون + سيليكون معتمد (مقاوم للعفن للحمامات)"], ["tools", "عام", "كلامبات وإكسسوارات التثبيت الأصلية"], ["tools", "واجهات", "عدة رفع مناسبة للألواح الكبيرة"], ["tools", "عام", "مهمات السلامة: قفازات مقاومة للقطع، نظارة، حذاء أمان"], ["agreement", "عام", "اعتماد نوع وسمك الزجاج (سيكوريت/دوبل/لامينيتد) لكل استخدام"], ["agreement", "عام", "أخذ المقاسات النهائية بالقياس على الطبيعة وليس من المخطط"], ["agreement", "كبائن", "التأكيد على أن الزجاج مقسّى (Tempered) في الكبائن والقواطيع"], ["agreement", "عام", "التأكد من صلاحية الحائط/الأرضية لتحمل وزن الزجاج"], ["agreement", "كبائن", "اعتماد اتجاه فتح الباب ونوع الإكسسوارات"], ["agreement", "مرايات", "الاتفاق على طريقة التثبيت ومعالجة ظهر المرآة ضد الرطوبة"], ["monitoring", "مرايات", "ثبات التثبيت وعدم ملامسة ظهر المرآة للرطوبة مباشرة"], ["monitoring", "كبائن", "التأكد من ميول أرضية الحمام لمنع خروج المياه من الكابينة"], ["monitoring", "كبائن", "تركيب الجوانات بشكل كامل ومنع نقاط التسريب"], ["monitoring", "قواطيع", "رأسية الألواح واستقامة الوصلات بالميزان"], ["monitoring", "واجهات", "سلامة نظام التثبيت ومقاومته للرياح والعزل حول الإطار"], ["monitoring", "عام", "استقامة ونظافة خط السيليكون في كل المحيط"], ["handover", "عام", "فحص الألواح من الخدوش أو الكسر عند الحواف"], ["handover", "كبائن", "اختبار التسريب برش المياه لمدة كافية"], ["handover", "عام", "فتح وغلق الأبواب والتأكد من ثبات الإكسسوارات"], ["handover", "عام", "ثبات كامل لكل الألواح بدون أي حركة"], ["handover", "عام", "تنظيف نهائي للزجاج + توقيع محضر استلام"]], "حدائق ولاندسكيب": [["tools", "زراعة", "أدوات زراعة: كوريك، فأس، مقص تقليم، أدوات حفر"], ["tools", "زراعة", "ماكينة قص نجيل بحالة سليمة"], ["tools", "عام", "عربة نقل تربة ومخلفات"], ["tools", "عام", "خرطوم مياه + وصلات للري المبدئي"], ["tools", "لاند سكيب", "ميزان ليزر / خيط علام لضبط المناسيب والميول"], ["tools", "لاند سكيب", "أدوات رصف: شاكوش مطاطي، هراس، قدة"], ["tools", "عام", "مهمات السلامة: قفازات، حذاء أمان، قبعة شمس"], ["agreement", "عام", "اعتماد مخطط اللاند سكيب وأنواع النباتات مع العميل"], ["agreement", "زراعة", "الاتفاق على نوع التربة الزراعية وسمك الطبقة"], ["agreement", "عام", "التأكد من تنفيذ العزل تحت الأحواض المزروعة قبل الردم"], ["agreement", "عام", "التأكد من جاهزية شبكة الري ومصدر التغذية"], ["agreement", "لاند سكيب", "اعتماد مناسيب الممرات وميول تصريف المياه"], ["agreement", "زراعة", "التأكد من مناسبة النباتات للمناخ ولاتجاه الشمس في الموقع"], ["monitoring", "زراعة", "عمق الغرس ومسافات الزراعة مطابقة للمخطط"], ["monitoring", "زراعة", "جودة التربة والسماد المستخدم"], ["monitoring", "لاند سكيب", "مناسيب الممرات والميول تمنع تجمع المياه"], ["monitoring", "لاند سكيب", "تنفيذ طبقة الأساس المدكوكة تحت الإنترلوك/البلاط"], ["monitoring", "عام", "تشغيل شبكة الري والتأكد من تغطية كل المناطق المزروعة"], ["monitoring", "عام", "كابلات إضاءة الحديقة داخل مواسير معزولة ومدفونة بعمق آمن"], ["handover", "زراعة", "جميع النباتات مثبتة وصحية وبدون ذبول"], ["handover", "عام", "تشغيل شبكة الري والتايمر واختبارها بالكامل"], ["handover", "لاند سكيب", "عدم وجود تجمعات مياه بعد التشغيل أو المطر"], ["handover", "عام", "تشغيل إضاءة الحديقة بالكامل"], ["handover", "عام", "نظافة الموقع + تسليم جدول ري وصيانة مكتوب للعميل"], ["handover", "عام", "توقيع محضر استلام من العميل / المشرف"]], "مباني": [["tools", "عام", "قدة ألومنيوم مستقيمة بأطوال مختلفة"], ["tools", "عام", "ميزان مياه + ميزان خيط (شاقول) + ميزان ليزر"], ["tools", "عام", "خيط علام لضبط استقامة المداميك"], ["tools", "عام", "مسطرين وقصعة وأدوات البناء"], ["tools", "عام", "خلاط مونة أو عربة خلط + أدوات نقل"], ["tools", "عام", "منشار طوب أو صاروخ باسطوانة قطع جديدة"], ["tools", "عام", "دريل + أشاير ربط بالأعمدة"], ["tools", "عام", "سقالة أو سلم آمن للأدوار العليا"], ["tools", "عام", "مهمات السلامة: خوذة، قفازات، حذاء أمان"], ["agreement", "عام", "اعتماد مخطط توزيع الحوائط والفتحات على الطبيعة"], ["agreement", "عام", "الاتفاق على نوع الطوب (طفلي/أسمنتي/بلوك) ومقاسه"], ["agreement", "عام", "الاتفاق على نسب خلط المونة ونوع الرمل"], ["agreement", "فتحات", "تحديد أماكن الأبواب والشبابيك ومناسيبها بدقة"], ["agreement", "أعتاب", "تحديد أماكن الأعتاب الخرسانية وأطوال الركوب"], ["agreement", "عام", "ترطيب الطوب قبل البناء والتأكد من نظافة سطح البدء"], ["monitoring", "عام", "ضبط الرأسية والأفقية بالميزان أول بأول"], ["monitoring", "عام", "انتظام اللحامات وعدم تطابقها رأسيًا بين المداميك"], ["monitoring", "عام", "ملء اللحامات بالمونة بالكامل بدون فراغات"], ["monitoring", "أعتاب", "تركيب الأعتاب فوق الفتحات بطول ركوب كافٍ على الجانبين"], ["monitoring", "عام", "ربط المباني بالأعمدة بأشاير أو شبك"], ["monitoring", "عام", "ترك الفراغ العلوي وملؤه بعد الهبوط (طوب مائل)"], ["monitoring", "فتحات", "مطابقة أبعاد الفتحات للمخطط ومقاسات الأبواب والشبابيك"], ["handover", "عام", "فحص رأسية واستواء الحوائط بالقدة"], ["handover", "فتحات", "مطابقة أماكن وأبعاد الفتحات النهائية"], ["handover", "عام", "عدم وجود شروخ أو لحامات غير مملوءة"], ["handover", "عام", "نظافة الموقع من مخلفات المباني"], ["handover", "عام", "توقيع محضر استلام من العميل / المشرف"]], "رخام": [["tools", "عام", "صاروخ بأسطوانة قطع رخام/جرانيت جديدة"], ["tools", "عام", "ماكينة جلي وتلميع + أحجار جلي بدرجات مختلفة"], ["tools", "عام", "كؤوس شفط لنقل وتركيب الألواح"], ["tools", "عام", "ميزان ليزر + قدة ألومنيوم + خيط علام"], ["tools", "عام", "مالج ومشط + مونة/لاصق معتمد"], ["tools", "عام", "شاكوش مطاطي لضبط المناسيب"], ["tools", "عام", "أدوات تلحيم وسد الفواصل (Epoxy / معجون رخام) بلون مطابق"], ["tools", "عام", "مهمات السلامة: كمامة، نظارة، قفازات، حذاء أمان"], ["agreement", "عام", "اعتماد الشيت/العرق (Slab) واتجاه العروق مع العميل قبل القص"], ["agreement", "عام", "أخذ المقاسات الفعلية بالقياس على الطبيعة"], ["agreement", "عام", "تحديد أماكن الوصلات (Joints) وتقليلها قدر الإمكان"], ["agreement", "عام", "الاتفاق على نوع تشطيب الحواف (نص دائري / شطف / مستقيم)"], ["agreement", "عام", "اعتماد سمك الرخام المناسب لكل استخدام"], ["agreement", "عام", "معالجة ظهر الألواح ضد الرطوبة والتبقع قبل التركيب"], ["monitoring", "أرضيات", "استواء ومناسيب الألواح وتساوي الفواصل"], ["monitoring", "حوائط", "ثبات التثبيت واستخدام أشاير/كلامبات للألواح الكبيرة"], ["monitoring", "سلالم", "تساوي ارتفاع الدرجات وتنفيذ الأنف والتخشين المانع للانزلاق"], ["monitoring", "أحواض", "دقة فتحة الحوض والحنفية وسلامة الحواف من الكسر"], ["monitoring", "مطابخ", "استواء سطح المطبخ ودقة القص حول البوتاجاز والحوض"], ["monitoring", "عتب", "استقامة العتب ومطابقة المنسوب لباقي الفتحات"], ["monitoring", "عام", "تطابق العروق واتجاهها عند كل وصلة"], ["monitoring", "عام", "عدم وجود فراغات أسفل الألواح (فحص بالطرق الخفيف)"], ["handover", "عام", "جلي وتلميع نهائي بمستوى لمعان موحد"], ["handover", "عام", "خلو الأسطح من الخدوش أو البقع أو اختلاف اللون"], ["handover", "عام", "تساوي الفواصل وسدها بلون مطابق"], ["handover", "عام", "تنفيذ المعالجة (Sealing) ضد التبقع خاصة في المطابخ والحمامات"], ["handover", "عام", "نظافة الموقع + توقيع محضر استلام"]], "سيراميك وبورسلين": [["tools", "عام", "ميزان ليزر + ميزان مياه (قدة) بطول مناسب"], ["tools", "عام", "صاروخ باسطوانة قطع بورسلين جديدة وغير مستهلكة"], ["tools", "عام", "قصافة سيراميك يدوية دقيقة وسليمة"], ["tools", "عام", "مالج + مشط لاصق بمقاس مناسب لسمك البلاط"], ["tools", "عام", "فواصل بلاستيك (صلبان) بالمقاس المتفق عليه وبكمية كافية"], ["tools", "عام", "شاكوش مطاطي لضبط ارتفاع البلاطات"], ["tools", "عام", "خلاط كهربائي + دلاء نظيفة لخلط اللاصق"], ["tools", "عام", "خيط علام لضبط الخطوط والاتجاهات"], ["tools", "عام", "أدوات تنظيف الجراوت (إسفنج، جرافة مطاط)"], ["tools", "عام", "مهمات السلامة: نظارة، كمامة، قفازات، واقي ركبة"], ["agreement", "عام", "اعتماد النوع والموديل ورقم التشغيلة (Batch) موحد للكمية كلها"], ["agreement", "عام", "الاتفاق على نمط التركيب (فرز/مصفوف/سباعي) واتجاهه"], ["agreement", "عام", "التأكد من توفر الكمية الكافية مع نسبة هالك مناسبة"], ["agreement", "عام", "التأكد من انتهاء أعمال السباكة والعزل واختبارها قبل البدء"], ["agreement", "عام", "الاتفاق على عرض الفاصل ولون الجراوت"], ["agreement", "خارجي", "اعتماد لاصق ومونة مقاومة للعوامل الجوية وبلاط مانع للانزلاق"], ["monitoring", "أرضيات", "فحص استواء الأرضية ومناسيبها قبل التركيب"], ["monitoring", "أرضيات", "متابعة ميول أرضيات الحمامات نحو نقطة التصريف"], ["monitoring", "حوائط", "بدء التركيب من منسوب مضبوط ومحاذاة الفواصل الرأسية مع الأرضية"], ["monitoring", "موزايكو", "استخدام لاصق أبيض ومشط مناسب مع ضبط استقامة الشبك"], ["monitoring", "أحواض", "دقة القص حول الحوض والمواسير وسلامة الحواف"], ["monitoring", "خارجي", "ضبط الميول لتصريف مياه الأمطار وعدم تجمعها"], ["monitoring", "عام", "انتظام الفواصل (الفوج) بين البلاطات في كل الاتجاهات"], ["monitoring", "عام", "فحص عدم وجود فراغات أسفل البلاط بالطرق الخفيف"], ["handover", "عام", "فحص استواء الأسطح بالكامل بصريًا وبالقدة"], ["handover", "عام", "خلو البلاط من الشروخ أو الخدوش أو اختلاف اللون"], ["handover", "عام", "تنظيف فواصل الجراوت وانتظامها ولونها الموحد"], ["handover", "عام", "التأكد من عدم وجود بلاطات مفرغة أو متحركة"], ["handover", "عام", "نظافة الأرضيات بالكامل + توقيع محضر استلام"]], "ستيل": [["tools", "عام", "ماكينة لحام سليمة + أقنعة لحام معتمدة"], ["tools", "عام", "صاروخ بأسطوانات قطع وتجليخ جديدة"], ["tools", "عام", "دريل + بنط حديد وخرسانة"], ["tools", "عام", "ميزان ليزر + شاقول + كوس قياس زوايا"], ["tools", "عام", "كلامبات وملازم تثبيت بأعداد كافية"], ["tools", "عام", "مسدس رش دهان أساس (برايمر) مانع للصدأ"], ["tools", "عام", "طفاية حريق قريبة من منطقة اللحام"], ["tools", "عام", "مهمات السلامة: قناع لحام، قفازات جلد، أوفرول، حذاء أمان"], ["agreement", "عام", "اعتماد الرسومات التنفيذية والقطاعات والسماكات"], ["agreement", "عام", "الاتفاق على نوع الحديد (أسود/مجلفن/ستانلس) ودرجته"], ["agreement", "عام", "اعتماد نظام الحماية من الصدأ (جلفنة / برايمر + دوكو)"], ["agreement", "عام", "الاتفاق على طريقة التثبيت في الخرسانة (بلاطات وبراغي كيميائية)"], ["agreement", "برجولات", "مراجعة أحمال التصميم ومقاومة الرياح للبرجولات والأسوار"], ["agreement", "عام", "اعتماد اللون النهائي بعينة"], ["monitoring", "تعديلات", "عدم المساس بأي عنصر إنشائي بدون موافقة مكتوبة"], ["monitoring", "عام", "جودة اللحام واستمراريته وإزالة الخبث أول بأول"], ["monitoring", "عام", "تجليخ ومعالجة اللحامات قبل الدهان"], ["monitoring", "برجولات", "رأسية القوائم وثبات التثبيت في القواعد"], ["monitoring", "أسوار", "استقامة وارتفاع موحد على طول السور"], ["monitoring", "أبواب", "خلوص الفتح وسلاسة المفصلات وثبات الحلق"], ["monitoring", "سلالم", "تساوي الدرجات وثبات الدرابزين وارتفاعه الآمن (90 سم على الأقل)"], ["monitoring", "عام", "دهان أساس مانع للصدأ فور انتهاء اللحام مباشرة"], ["handover", "عام", "خلو الأسطح من لحامات ظاهرة أو حواف حادة"], ["handover", "عام", "دهان نهائي متجانس بدون تجاعيد أو مناطق مكشوفة"], ["handover", "سلالم", "اختبار حمل وثبات الدرابزين بالضغط اليدوي"], ["handover", "أبواب", "فتح وغلق كامل واختبار الكالون والإكسسوارات"], ["handover", "عام", "نظافة الموقع + توقيع محضر استلام"]], "شاترز": [["tools", "عام", "دريل + طقم مفكات + بنط تثبيت مناسبة"], ["tools", "عام", "ميزان ليزر + شاقول لضبط المسارات"], ["tools", "موتور", "عدة كهرباء لتوصيل الموتور + تستر"], ["tools", "عام", "سلم أو سقالة مناسبة لارتفاع الفتحة"], ["tools", "ريموت", "الريموتات ووحدات التحكم وأدوات البرمجة"], ["tools", "عام", "مهمات السلامة: خوذة، قفازات، نظارة"], ["agreement", "عام", "أخذ مقاسات الفتحات على الطبيعة وليس من المخطط"], ["agreement", "عام", "اعتماد نوع الشاتر والخامة واللون مع العميل"], ["agreement", "عام", "تحديد مكان الصندوق (Box) والمسار قبل التشطيبات"], ["agreement", "موتور", "التأكد من جاهزية نقطة كهرباء ومفتاح لكل شاتر"], ["agreement", "موتور", "الاتفاق على نظام الفتح اليدوي الطارئ عند انقطاع الكهرباء"], ["monitoring", "عام", "أفقية ورأسية المسارات (Guides) بالميزان قبل التثبيت النهائي"], ["monitoring", "عام", "ثبات الصندوق وتحميله بشكل آمن على العنصر الإنشائي"], ["monitoring", "موتور", "توصيل الموتور بالكهرباء بشكل معزول وآمن"], ["monitoring", "موتور", "ضبط حدود الفتح والغلق (Limits) بدقة"], ["monitoring", "عام", "عزل محيط الصندوق لمنع تسريب الهواء والمياه والحشرات"], ["handover", "عام", "تشغيل كامل: فتح وغلق عدة مرات بدون احتكاك أو صوت عالٍ"], ["handover", "ريموت", "اختبار الريموت والمفتاح الجداري لكل شاتر"], ["handover", "موتور", "اختبار نظام الفتح اليدوي الطارئ"], ["handover", "عام", "نظافة الموقع + تسليم الريموتات والضمان"], ["handover", "عام", "توقيع محضر استلام من العميل / المشرف"]], "ألوميتال": [["tools", "عام", "ميزان ليزر + شاقول + متر قياس دقيق"], ["tools", "عام", "دريل + بنط تثبيت مناسبة لنوع الحائط"], ["tools", "عام", "مسدس سيليكون + سيليكون خارجي معتمد"], ["tools", "عام", "كؤوس شفط لتركيب ألواح الزجاج"], ["tools", "عام", "عدة قص وتجميع القطاعات + كلامبات"], ["tools", "عام", "فوم عزل لملء الفراغات حول الإطار"], ["tools", "عام", "مهمات السلامة: قفازات، نظارة، حزام أمان عند الواجهات"], ["agreement", "عام", "أخذ مقاسات الفتحات على الطبيعة بعد المحارة"], ["agreement", "عام", "اعتماد نوع القطاع والماركة ونوع الزجاج (سنجل/دوبل)"], ["agreement", "عام", "اعتماد نوع الفتح (مفصلي / جرار / شباك) لكل فتحة"], ["agreement", "عام", "اعتماد اللون والتشطيب ونوع الجوانات والإكسسوارات"], ["agreement", "عام", "الاتفاق على متطلبات العزل الحراري والصوتي"], ["agreement", "واجهات", "مراجعة مقاومة الرياح ونظام التثبيت للواجهات"], ["monitoring", "عام", "ضبط رأسية وأفقية الإطار بالميزان قبل التثبيت النهائي"], ["monitoring", "عام", "عدد ومسافات مسامير التثبيت مطابقة للمواصفة"], ["monitoring", "عام", "حشو وعزل الفراغ حول الإطار بالفوم ثم السيليكون"], ["monitoring", "شبابيك", "تركيب مصارف المياه (Weep Holes) والتأكد من عدم انسدادها"], ["monitoring", "عام", "سلامة الجوانات في كل المحيط بدون فجوات"], ["monitoring", "قواطيع", "رأسية الألواح واستقامة الوصلات"], ["monitoring", "واجهات", "التأكد من نظام التثبيت المعتمد وتحمله للأحمال"], ["handover", "عام", "فتح وغلق كل الضلف بسلاسة وبدون احتكاك"], ["handover", "عام", "اختبار تسريب المياه برش خرطوم على الفتحات من الخارج"], ["handover", "عام", "خلو القطاعات من الخدوش أو التشوهات"], ["handover", "عام", "سيليكون نظيف ومستقيم في كل المحيط"], ["handover", "عام", "نظافة الموقع + تسليم الضمان + محضر استلام"]], "عزل": [["tools", "عام", "فرش ورولات عزل نظيفة ومخصصة"], ["tools", "أسطح", "مسدس لحام حراري + أسطوانة غاز (للفائف البيتومين)"], ["tools", "عام", "خلاط كهربائي + دلاء نظيفة للمواد الأسمنتية"], ["tools", "عام", "مالج وأدوات فرد ومعالجة الأركان"], ["tools", "عام", "أدوات تنظيف وتجهيز السطح (فرشاة سلك، شفاط)"], ["tools", "عام", "ميزان لضبط الميول قبل العزل"], ["tools", "عام", "مهمات السلامة: قفازات حرارية، كمامة، نظارة، حذاء أمان"], ["tools", "عام", "طفاية حريق عند استخدام اللحام الحراري"], ["agreement", "عام", "اعتماد نوع العزل المناسب لكل منطقة ومطابقته للمواصفة"], ["agreement", "عام", "معالجة ونظافة السطح وسد الشروخ قبل البدء"], ["agreement", "أسطح", "تنفيذ طبقة ميول (فوم / صبة ميول) قبل العزل"], ["agreement", "عام", "معالجة الأركان بزوايا مائلة (Fillet) لمنع تمزق العزل"], ["agreement", "حمامات", "التأكد من انتهاء السباكة واجتياز اختبار الضغط قبل العزل"], ["agreement", "عام", "الاتفاق على مدة الضمان المكتوب للعزل"], ["monitoring", "حمامات", "رفع العزل على الحوائط بارتفاع 30 سم على الأقل (وأعلى في منطقة الدش)"], ["monitoring", "حمامات", "تنفيذ اختبار الغمر لمدة 48 ساعة قبل التبليط وتوثيقه بالصور"], ["monitoring", "أسطح", "تراكب اللفائف بعرض كافٍ ولحامها بإحكام عند الوصلات"], ["monitoring", "أسطح", "رفع العزل عند الحوائط والمواسير وتثبيته بشكل محكم"], ["monitoring", "زراعة", "تنفيذ طبقة حماية للعزل وطبقة تصريف قبل ردم التربة"], ["monitoring", "صوت", "استمرارية العزل بدون فجوات ومعالجة كل النقاط المخترقة"], ["monitoring", "حرارة", "سمك العزل مطابق للمواصفة وعدم وجود جسور حرارية"], ["handover", "عام", "توثيق نتيجة اختبار الغمر/التشغيل بالصور والتاريخ"], ["handover", "عام", "عدم وجود أي رطوبة أسفل أو حول المنطقة المعزولة"], ["handover", "عام", "تنفيذ طبقة الحماية فوق العزل قبل المرحلة التالية"], ["handover", "عام", "تسليم ضمان مكتوب من المنفذ بمدة محددة"], ["handover", "عام", "نظافة الموقع + توقيع محضر استلام"]], "مكافحة حريق": [["tools", "مياه", "عدة تشريب ولحام مواسير الحريق + مفاتيح ربط"], ["tools", "مياه", "طلمبة اختبار ضغط بجهاز قياس معاير"], ["tools", "عام", "دريل + حوامل تثبيت معتمدة"], ["tools", "حساسات", "عدة كهرباء + جهاز اختبار دخان (Smoke Tester)"], ["tools", "عام", "سلم أو سقالة مناسبة لارتفاع السقف"], ["tools", "عام", "مهمات السلامة: خوذة، قفازات، نظارة"], ["agreement", "عام", "اعتماد المخطط من الجهة المختصة (الحماية المدنية) إن لزم"], ["agreement", "مياه", "الاتفاق على نوع الشبكة (رشاشات / حنفيات) ومقاسات المواسير والضغط"], ["agreement", "حساسات", "تحديد نوع الحساسات (دخان / حرارة) ومساحة التغطية لكل واحد"], ["agreement", "توريدات", "مراجعة شهادات المطابقة للتوريدات قبل التوريد"], ["agreement", "مياه", "التأكد من مصدر المياه وسعة الخزان وقدرة الطلمبة"], ["monitoring", "مياه", "اختبار ضغط الشبكة وتسجيل القراءة بالتاريخ"], ["monitoring", "مياه", "تثبيت المواسير بحوامل معتمدة ودهانها باللون الأحمر"], ["monitoring", "حساسات", "مسافات التغطية وارتفاع التركيب مطابق للكود"], ["monitoring", "حساسات", "توصيل الحساسات بلوحة الإنذار وترقيم المناطق (Zones)"], ["monitoring", "عام", "عدم حجب الرشاشات أو الحساسات بالأسقف المستعارة أو الديكورات"], ["monitoring", "توريدات", "مطابقة الطفايات لنوع الحريق المتوقع وصلاحية تاريخها"], ["handover", "مياه", "اختبار تشغيلي للشبكة والطلمبة تحت الضغط التشغيلي"], ["handover", "حساسات", "اختبار كل حساس على حدة بجهاز الدخان"], ["handover", "عام", "اختبار لوحة الإنذار والصفارات في كل المناطق"], ["handover", "توريدات", "تسليم شهادات المطابقة والضمان للعميل"], ["handover", "عام", "تدريب العميل/الأمن على الاستخدام + توقيع محضر استلام"]], "سمارت هوم": [["tools", "عام", "لاب توب / موبايل لبرمجة وضبط النظام"], ["tools", "عام", "طقم مفكات دقيقة + عدة كهرباء + تستر"], ["tools", "عام", "جهاز اختبار شبكة (Cable Tester) + كريمبر"], ["tools", "عام", "راوتر / نقطة شبكة للاختبار أثناء التركيب"], ["tools", "عام", "سلم مناسب + ميزان لضبط تركيب اللوحات والحساسات"], ["tools", "عام", "مهمات السلامة: قفازات عازلة، نظارة"], ["agreement", "عام", "اعتماد النظام والبروتوكول (سلكي / لاسلكي) مع العميل"], ["agreement", "عام", "تحديد السيناريوهات المطلوبة وكتابتها قبل التنفيذ"], ["agreement", "عام", "التأكد من تأسيس الكابلات المناسبة قبل التشطيبات"], ["agreement", "عام", "تحديد مكان لوحة التحكم (Rack) والتأكد من تهويتها"], ["agreement", "عام", "التأكد من تغطية شبكة الواي فاي لكل المناطق المطلوبة"], ["agreement", "عام", "الاتفاق على طريقة التشغيل اليدوي عند انقطاع النت أو الكهرباء"], ["monitoring", "إنارة", "توافق الدرايفرات مع نوع الإضاءة ومنع الوميض (Flickering)"], ["monitoring", "أبواب", "تركيب القفل الذكي مع وجود طريقة فتح احتياطية دائمًا"], ["monitoring", "ستائر", "ضبط حدود الفتح والغلق وثبات المسار وإخفاء الموتور"], ["monitoring", "تكييفات", "توصيل وحدة التحكم بالتكييف واختبار الاستجابة"], ["monitoring", "عام", "ترقيم وتوصيف كل الكابلات داخل اللوحة"], ["monitoring", "عام", "اختبار كل نقطة قبل تقفيل الأسقف والحوائط"], ["handover", "عام", "اختبار كل السيناريوهات المتفق عليها مع العميل"], ["handover", "عام", "تشغيل من التطبيق ومن المفاتيح اليدوية معًا"], ["handover", "عام", "أخذ نسخة احتياطية من البرمجة وتسليمها للعميل"], ["handover", "عام", "تسليم بيانات النظام والتطبيقات للعميل بشكل آمن"], ["handover", "عام", "تدريب العميل على الاستخدام + ضمان ودعم فني مكتوب"], ["handover", "عام", "توقيع محضر استلام من العميل / المشرف"]], "كاميرات مراقبة": [["tools", "عام", "عدة تركيب + طقم مفكات + دريل وبنط"], ["tools", "عام", "جهاز اختبار كاميرات (Test Monitor) لضبط الزوايا"], ["tools", "شبكة", "كريمبر + جهاز اختبار شبكة"], ["tools", "عام", "سلم أو سقالة مناسبة لارتفاع التركيب"], ["tools", "تسجيل", "لاب توب لبرمجة الجهاز وضبط الإعدادات"], ["tools", "عام", "مواسير ومجارٍ لحماية الكابلات"], ["tools", "عام", "مهمات السلامة: خوذة، قفازات، حزام أمان عند الارتفاعات"], ["agreement", "عام", "اعتماد مخطط أماكن الكاميرات وزوايا التغطية مع العميل"], ["agreement", "عام", "اعتماد نوع الكاميرات (IP / Analog) والدقة والرؤية الليلية"], ["agreement", "تسجيل", "تحديد مكان جهاز التسجيل وسعة التخزين ومدة الاحتفاظ المطلوبة"], ["agreement", "شبكة", "اعتماد نوع الكابلات وطريقة التغذية (PoE) ومسارها"], ["agreement", "عام", "مراعاة الخصوصية وعدم توجيه الكاميرات لمناطق غير مصرح بها"], ["agreement", "شبكة", "التأكد من متطلبات النت للمشاهدة عن بعد"], ["monitoring", "شبكة", "مرور الكابلات داخل مواسير محمية وبعيدًا عن كابلات القوى"], ["monitoring", "عام", "ثبات تركيب الكاميرا وضبط الزاوية فعليًا على الشاشة"], ["monitoring", "عام", "اختبار الرؤية الليلية والتأكد من عدم انعكاس الإضاءة على العدسة"], ["monitoring", "تسجيل", "تأمين جهاز التسجيل في مكان مغلق وجيد التهوية"], ["monitoring", "عام", "توصيل النظام بمصدر كهرباء احتياطي (UPS)"], ["monitoring", "شبكة", "ترقيم وتوصيف كل الكابلات في اللوحة"], ["handover", "عام", "عرض كل الكاميرات على الشاشة والتأكد من التغطية المطلوبة"], ["handover", "تسجيل", "اختبار التسجيل والاسترجاع وحساب مدة التخزين الفعلية"], ["handover", "شبكة", "اختبار المشاهدة عن بعد من موبايل العميل"], ["handover", "تسجيل", "تغيير كلمة المرور الافتراضية وتسليمها للعميل بشكل آمن"], ["handover", "عام", "تدريب العميل على الاستخدام + تسليم الضمان"], ["handover", "عام", "توقيع محضر استلام من العميل / المشرف"]]};


/* ===== CHECKLIST_TRADES ===== */
const CHECKLIST_TRADES = Object.keys(SITE_CHECKLIST_TEMPLATES_DEFAULT);


/* ===== CHECKLIST_PHASE_ORDER ===== */
const CHECKLIST_PHASE_ORDER = ['tools','agreement','monitoring','handover'];


/* ===== CHECKLIST_PHASE_LABEL ===== */
const CHECKLIST_PHASE_LABEL = { tools:'العدة والمعدات', agreement:'الاتفاق قبل التنفيذ', monitoring:'المتابعة أثناء العمل', handover:'الاستلام النهائي' };


/* ===== CHECKLIST_STATUS_ORDER ===== */
const CHECKLIST_STATUS_ORDER = ['pending','match','mismatch','na'];


/* ===== CHECKLIST_STATUS_CLASS ===== */
const CHECKLIST_STATUS_CLASS = { pending:'cl-pending', match:'cl-match', mismatch:'cl-mismatch', na:'cl-na' };


/* ===== getChecklistTemplate ===== */
function getChecklistTemplate(trade){
  const ov = state.checklistTemplateOverrides && state.checklistTemplateOverrides[trade];
  return ov || SITE_CHECKLIST_TEMPLATES_DEFAULT[trade] || [];
}


/* ===== renderWorkerAssignedSnags ===== */
function renderWorkerAssignedSnags(workerName){
  const wrap = document.getElementById('worker-assigned-snags-list');
  if(!wrap) return;
  const items = [];
  (state.projects || []).forEach(p=>{
    (p.snagList || []).forEach(row=>{
      if(row.assignee===workerName && (row.task || row.category)){
        items.push({ project: p, row });
      }
    });
  });
  items.sort((a,b)=> (a.row.done - b.row.done) || (new Date(b.row.createdAt) - new Date(a.row.createdAt)));

  if(items.length===0){
    wrap.innerHTML = '<div class="no-hist">مفيش ملاحظات متكلف بيها دلوقتي</div>';
    return;
  }
  wrap.innerHTML = items.map(({project, row})=>`
    <div class="pd-row">
      <input type="checkbox" class="snag-done-check" ${row.done ? 'checked' : ''} onchange="toggleWorkerAssignedSnag('${project.id}','${row.id}',this.checked)" title="تم" style="margin-inline-end:8px;">
      <div class="pd-row-main">
        <div class="pd-row-title" style="${row.done ? 'text-decoration:line-through;color:var(--muted);' : ''}">${escapeHtml(row.task || 'بند: '+row.category)}</div>
        <div class="pd-row-sub">${escapeHtml(project.name)}${row.category ? ' — '+escapeHtml(row.category) : ''}</div>
      </div>
    </div>
  `).join('');
}


/* ===== toggleWorkerAssignedSnag ===== */
async function toggleWorkerAssignedSnag(projectId, rowId, checked){
  const p = (state.projects || []).find(x=>x.id===projectId);
  if(!p) return;
  const row = (p.snagList || []).find(r=>r.id===rowId);
  if(!row) return;
  row.done = checked;
  const w = (state.workers || []).find(x=>x.id===activeWorkerId);
  if(w) renderWorkerAssignedSnags(w.name);
  await saveState();
}


/* ===== checklistCounts ===== */
function checklistCounts(items){
  const c = { match:0, mismatch:0, pending:0, na:0, total: items.length };
  items.forEach(it=>{ c[it.status||'pending']++; });
  return c;
}


/* ===== allTasksFilter ===== */
let allTasksFilter = 'pending';

/* ===== openAllTasksModal ===== */
function openAllTasksModal(){
  allTasksFilter = 'pending';
  document.querySelectorAll('#all-tasks-filter-toggle .cat-opt').forEach(el=>{
    el.classList.toggle('selected', el.dataset.filter==='pending');
  });
  renderAllTasksList();
  document.getElementById('overlay-all-tasks').classList.add('show');
}


/* ===== renderAllTasksList ===== */
function renderAllTasksList(){
  const today = new Date().toISOString().slice(0,10);
  let items = [];
  (state.projects || []).forEach(p=>{
    (p.snagList || []).forEach(row=>{
      if(!row.task && !row.category) return; // skip still-empty starter rows
      items.push({ kind:'snag', project: p, id: row.id, text: row.task || ('بند: '+row.category), category: row.category, assignee: row.assignee, dueDate: row.dueDate, done: !!row.done });
    });
  });
  (state.boardTasks || []).forEach(t=>{
    if(!t.projectId) return; // general/daily tasks aren't tied to a project — handled in "المهام" tab instead
    const p = (state.projects || []).find(x=>x.id===t.projectId);
    if(!p) return;
    const typeLabel = (BD_TYPE_META.find(m=>m.key===t.activityType)||{}).label;
    items.push({ kind:'board', project: p, id: t.id, text: t.text, category: typeLabel || null, assignee: bdPersonName(t.assignedTo), dueDate: t.dueDate, done: !!t.done });
  });
  if(allTasksFilter==='pending') items = items.filter(i=>!i.done);

  items.sort((a,b)=>{
    const aOverdue = a.dueDate && a.dueDate < today && !a.done;
    const bOverdue = b.dueDate && b.dueDate < today && !b.done;
    if(aOverdue !== bOverdue) return aOverdue ? -1 : 1;
    if(a.dueDate && b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
    if(a.dueDate) return -1;
    if(b.dueDate) return 1;
    return 0;
  });

  const list = document.getElementById('all-tasks-list');
  if(items.length===0){
    list.innerHTML = `<div class="no-hist">${allTasksFilter==='pending' ? 'مفيش تاسكات لسه معلقة — تمام 🎉' : 'مفيش تاسكات خالص'}</div>`;
    return;
  }
  list.innerHTML = items.map(it=>{
    const isOverdue = it.dueDate && it.dueDate < today && !it.done;
    const dueLabel = it.dueDate ? new Date(it.dueDate + 'T00:00:00').toLocaleDateString('ar-EG', {day:'numeric', month:'short', year:'numeric', numberingSystem:'latn'}) : null;
    const sourceTag = it.kind==='board' ? '🗒️ مهام المشروع' : '🏁 استلام نهائي';
    return `<div class="pd-row">
      <input type="checkbox" class="snag-done-check" ${it.done ? 'checked' : ''} onchange="toggleAllTasksRow('${it.project.id}','${it.id}','${it.kind}',this.checked)" style="margin-inline-end:8px;">
      <div class="pd-row-main">
        <div class="pd-row-title" style="${it.done ? 'text-decoration:line-through;color:var(--muted);' : ''}">${escapeHtml(it.text)}</div>
        <div class="pd-row-sub">${sourceTag} — ${escapeHtml(it.project.name)}${it.category ? ' — '+escapeHtml(it.category) : ''}${it.assignee ? ' — '+escapeHtml(it.assignee) : ''}${dueLabel ? (isOverdue ? ' — ⚠️ فات معاده: ' : ' — مطلوب: ')+dueLabel : ''}</div>
      </div>
    </div>`;
  }).join('');
}


/* ===== toggleAllTasksRow ===== */
async function toggleAllTasksRow(projectId, rowId, kind, checked){
  if(kind==='board'){
    const t = (state.boardTasks || []).find(x=>x.id===rowId);
    if(!t) return;
    t.done = checked;
    t.stage = checked ? 'done' : (t.stage==='done' ? 'in_progress' : (t.stage||'not_started'));
    t.completedAt = checked ? Date.now() : null;
  }else{
    const p = (state.projects || []).find(x=>x.id===projectId);
    if(!p) return;
    const row = (p.snagList || []).find(r=>r.id===rowId);
    if(!row) return;
    row.done = checked;
  }
  renderAllTasksList();
  await saveState();
}


/* ===== SITE_CHECKLIST_TRADE_ICONS ===== */
const SITE_CHECKLIST_TRADE_ICONS = {
  'تكسير':'🔨','سباكة':'🚰','كهرباء':'⚡','محارة':'🧱','نقاشة':'🎨','جبس بورد':'⬜',
  'تهوية وتكييف':'❄️','أخشاب':'🪵','زجاج':'🪟','حدائق ولاندسكيب':'🌳','مباني':'🧱',
  'رخام':'⬛','سيراميك وبورسلين':'🔲','ستيل':'⚙️','شاترز':'🪟','ألوميتال':'🪟',
  'عزل':'💧','مكافحة حريق':'🧯','سمارت هوم':'🏠','كاميرات مراقبة':'📹'
};


/* ===== CHECKLIST_STATUS_LABEL ===== */
const CHECKLIST_STATUS_LABEL = { pending:'⏳ لم يُنفذ بعد', match:'✅ مطابق', mismatch:'❌ غير مطابق', na:'➖ لا ينطبق' };
