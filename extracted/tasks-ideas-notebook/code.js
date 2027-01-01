/* ===== bdAddProjectTask ===== */
function bdAddProjectTask(){
  bdOpenTaskModal({projectId: bdProjectFilterId});
}


/* ===== bdOpenProjectTasks ===== */
function bdOpenProjectTasks(){
  bdProjectFilterId = activeProjectDashboardId;
  const p = (state.projects||[]).find(x=>x.id===activeProjectDashboardId);
  document.getElementById('bd-project-tasks-name').textContent = p ? p.name : '';
  bdRenderProjectTasksModal();
  document.getElementById('overlay-project-tasks').classList.add('show');
}


/* ===== bdSwitchTab ===== */
function bdSwitchTab(tab){
  bdCurrentTab = tab;
  document.querySelectorAll('.bd-subtab').forEach(b=>{
    b.classList.toggle('active', b.dataset.bdTab===tab);
  });
  bdRender();
}


/* ===== bdSetWhoami ===== */
async function bdSetWhoami(p){
  bdWhoami = p;
  localStorage.setItem('bd-whoami', p);
  bdRenderWhoToggle();
}


/* ===== addIdeaCategory ===== */
async function addIdeaCategory(){
  const val = document.getElementById('iceNewCategory').value.trim();
  if(!val) return;
  state.ideaCategories = [...getIdeaCategories(), val];
  document.getElementById('iceNewCategory').value = '';
  renderIdeaCategoriesEditor();
  await saveState();
  showToast('اتضاف التصنيف');
}


/* ===== openIdeaCategoriesEditor ===== */
function openIdeaCategoriesEditor(){
  renderIdeaCategoriesEditor();
  document.getElementById('overlay-idea-categories-editor').classList.add('show');
}


/* ===== renderIdeaCategoriesEditor ===== */
function renderIdeaCategoriesEditor(){
  const cats = getIdeaCategories();
  document.getElementById('ice-list').innerHTML = cats.map((c,idx)=>`
    <div class="pd-row">
      <div class="pd-row-main"><div class="pd-row-title">${escapeHtml(c)}</div></div>
      <button type="button" class="qe-row-del" onclick="deleteIdeaCategory(${idx})">✕</button>
    </div>`).join('');
}


/* ===== deleteIdeaCategory ===== */
async function deleteIdeaCategory(idx){
  const cats = [...getIdeaCategories()];
  cats.splice(idx,1);
  state.ideaCategories = cats;
  renderIdeaCategoriesEditor();
  await saveState();
  showToast('اتحذف التصنيف');
}


/* ===== bdCurrentTab ===== */
let bdCurrentTab = 'home';


/* ===== bdHistoryFilter ===== */
let bdHistoryFilter = 'all';


/* ===== bdHomeTypeFilter ===== */
let bdHomeTypeFilter = 'all';


/* ===== BD_STAGE_ORDER ===== */
const BD_STAGE_ORDER = ['not_started','in_progress','blocked','done'];


/* ===== bdNextStage ===== */
function bdNextStage(s){ const i=BD_STAGE_ORDER.indexOf(s||'not_started'); return BD_STAGE_ORDER[(i+1)%BD_STAGE_ORDER.length]; }


/* ===== getIdeaCategories ===== */
function getIdeaCategories(){
  return (state.ideaCategories && state.ideaCategories.length) ? state.ideaCategories : IDEA_CATEGORIES_DEFAULT;
}


/* ===== detectIdeaPlatform ===== */
function detectIdeaPlatform(link){
  if(!link) return null;
  const l = link.toLowerCase();
  if(l.includes('instagram.com')) return {icon:'📸', label:'إنستجرام'};
  if(l.includes('tiktok.com')) return {icon:'🎵', label:'تيك توك'};
  if(l.includes('facebook.com') || l.includes('fb.watch') || l.includes('fb.com')) return {icon:'👍', label:'فيسبوك'};
  if(l.includes('youtube.com') || l.includes('youtu.be')) return {icon:'▶️', label:'يوتيوب'};
  if(l.includes('pinterest.')) return {icon:'📌', label:'بينتريست'};
  return {icon:'🔗', label:'لينك'};
}


/* ===== bdProjectName ===== */
function bdProjectName(id){ const p=(state.projects||[]).find(x=>x.id===id); return p?p.name:''; }


/* ===== bdRenderWhoToggle ===== */
function bdRenderWhoToggle(){
  document.querySelectorAll('.bd-who-btn').forEach(b=>{
    b.classList.toggle('bd-active', b.dataset.bdWho===bdWhoami);
  });
}


/* ===== bdRender ===== */
function bdRender(){
  if(bdCurrentTab!=='notebook' || currentView!=='board'){ bdNbFull = false; document.body.classList.remove('bd-nb-lock'); }
  bdRenderWhoToggle();
  const el = document.getElementById('bd-content');
  if(!el) return;
  if(bdCurrentTab==='home') el.innerHTML = bdRenderHome();
  else if(bdCurrentTab==='general') el.innerHTML = bdRenderGeneral();
  else if(bdCurrentTab==='notebook'){
    // never rebuild the board under a pen that's mid-stroke (e.g. a sync from the other phone) — do it right after
    if(bdNbBusy && document.getElementById('bdNb')){ bdNbPendingRender = true; }
    else { el.innerHTML = bdRenderNotebook(); bdAttachNotebookHandlers(); }
  }
  else if(bdCurrentTab==='ideas'){ el.innerHTML = bdRenderIdeas(); bdAttachIdeasHandlers(); }
  else if(bdCurrentTab==='history') el.innerHTML = bdRenderHistory();
  bdAttachHandlers();
  if(typeof updateNavBadges === 'function') updateNavBadges();
}


/* ===== bdTaskCard ===== */
function bdTaskCard(t){
  const today = bdTodayStr();
  const overdue = !t.done && t.dueDate && t.dueDate < today;
  const isToday = !t.done && (t.today || t.dueDate===today);
  const cls = 'bd-card '+(t.done?'bd-done':'')+' '+(overdue?'bd-overdue':(isToday?'bd-today-flag':''));
  const typeIcon = (BD_TYPE_META.find(m=>m.key===t.activityType)||{}).label || '';
  const stage = t.stage || 'not_started';
  return `
  <div class="${cls}" data-id="${t.id}">
    <div class="bd-card-actions">
      <button data-bd-action="edit-task" data-id="${t.id}">✏️</button>
      <button data-bd-action="delete-task" data-id="${t.id}">×</button>
    </div>
    <div class="bd-task-row">
      <div class="bd-check ${t.done?'bd-checked':''}" data-bd-action="toggle-task" data-id="${t.id}">${t.done?'✓':''}</div>
      <div style="flex:1;min-width:0;">
        <div class="bd-task-text ${t.done?'bd-strike':''}">${escapeHtml(t.text)}</div>
        <div class="bd-meta-row">
          <span class="bd-badge bd-stage-${stage}" data-bd-action="cycle-stage" data-id="${t.id}">${BD_STAGE_LABEL[stage]}</span>
          ${t.projectId?`<span class="bd-badge bd-outline">📁 ${escapeHtml(bdProjectName(t.projectId))}</span>`:''}
          ${t.assignedTo?`<span class="bd-badge bd-${t.assignedTo}">مطلوب من: ${bdPersonName(t.assignedTo)}</span>`:''}
          <span class="bd-badge bd-outline">كتبها: ${bdPersonName(t.createdBy)}</span>
          ${t.dueDate?`<span class="bd-badge ${overdue?'bd-overdue-b':'bd-date'}">📅 ${bdFmtDate(t.dueDate)}</span>`:''}
          ${typeIcon?`<span class="bd-badge bd-outline">${typeIcon}</span>`:''}
          <span class="bd-badge bd-outline" style="opacity:0.5;font-weight:500;">🕓 ${bdFmtCreated(t.createdAt)}</span>
        </div>
        ${(t.phone||t.link)?`<div class="bd-link-row">
          ${t.phone?`<a href="tel:${escapeHtml(t.phone)}">📞 ${escapeHtml(t.phone)}</a>`:''}
          ${t.link?`<a href="${escapeHtml(t.link)}" target="_blank" rel="noopener">🔗 لينك</a>`:''}
        </div>`:''}
        ${bdAttachHtml(t.attachments)}
      </div>
    </div>
  </div>`;
}


/* ===== BD_DAY_NAMES ===== */
const BD_DAY_NAMES = ['السبت','الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة'];


/* ===== bdWeekStart ===== */
function bdWeekStart(dateStr){
  // returns the Saturday (start of the Arabic work week) on/before the given date
  const d = new Date(dateStr+'T00:00:00');
  const jsDay = d.getDay(); // Sun=0 ... Sat=6
  const daysSinceSat = (jsDay + 1) % 7; // Sat->0, Sun->1, Mon->2 ... Fri->6
  d.setDate(d.getDate() - daysSinceSat);
  return bdTodayStr(d);
}


/* ===== bdRenderHome ===== */
function bdRenderHome(){
  let openTasks = (state.boardTasks||[]).filter(x=>!x.done);
  if(bdProjectFilterId) openTasks = openTasks.filter(x=>x.projectId===bdProjectFilterId);

  const filterRow = `
    <div class="bd-filter-row">
      <button data-bd-action="home-filter" data-v="all" class="${bdHomeTypeFilter==='all'?'bd-active':''}">الكل</button>
      ${BD_TYPE_META.map(tm=>`<button data-bd-action="home-filter" data-v="${tm.key}" class="${bdHomeTypeFilter===tm.key?'bd-active':''}">${tm.label}</button>`).join('')}
    </div>`;

  let visible = openTasks;
  if(bdHomeTypeFilter!=='all') visible = openTasks.filter(x=>(x.activityType||'none')===bdHomeTypeFilter);

  const weekStart = bdWeekStart(bdTodayStr());
  const weekDates = [];
  for(let i=0;i<7;i++) weekDates.push(bdAddDays(weekStart,i));
  const weekEnd = weekDates[6];

  const overdue = visible.filter(x=>x.dueDate && x.dueDate < weekStart);
  const noDate = visible.filter(x=>!x.dueDate);
  const later = visible.filter(x=>x.dueDate && x.dueDate > weekEnd);

  overdue.sort((a,b)=>a.dueDate.localeCompare(b.dueDate));
  later.sort((a,b)=>a.dueDate.localeCompare(b.dueDate));
  noDate.sort((a,b)=>b.createdAt-a.createdAt);

  let html = '';
  if(overdue.length){
    html += `<div style="font-weight:900;font-size:13px;margin:14px 0 8px;color:#C2547A;">⚠️ متأخر من قبل كده <span style="background:#C2547A;color:#fff;font-size:11px;padding:2px 9px;border-radius:10px;">${overdue.length}</span></div>`;
    html += overdue.map(bdTaskCard).join('');
  }

  weekDates.forEach((d,i)=>{
    const dayTasks = visible.filter(x=>x.dueDate===d);
    const isToday = d===bdTodayStr();
    html += `<div style="font-weight:900;font-size:13px;margin:14px 0 8px;${isToday?'color:var(--gold);':''}">
      ${isToday?'⭐ ':''}${BD_DAY_NAMES[i]} <span style="opacity:0.6;font-weight:500;">${bdFmtDate(d)}</span>
      ${dayTasks.length?`<span style="background:${isToday?'var(--gold)':'var(--charcoal)'};color:#fff;font-size:11px;padding:2px 9px;border-radius:10px;">${dayTasks.length}</span>`:''}
    </div>`;
    html += dayTasks.length ? dayTasks.map(bdTaskCard).join('') : '<div class="bd-empty" style="padding:12px;">مفيش مهام</div>';
  });

  if(later.length){
    html += `<div style="font-weight:900;font-size:13px;margin:14px 0 8px;">📅 بعد الأسبوع ده <span style="background:var(--charcoal);color:#fff;font-size:11px;padding:2px 9px;border-radius:10px;">${later.length}</span></div>`;
    html += later.map(bdTaskCard).join('');
  }
  if(noDate.length){
    html += `<div style="font-weight:900;font-size:13px;margin:14px 0 8px;">📋 من غير تاريخ <span style="background:var(--charcoal);color:#fff;font-size:11px;padding:2px 9px;border-radius:10px;">${noDate.length}</span></div>`;
    html += noDate.map(bdTaskCard).join('');
  }

  return `
    <div style="font-weight:900;font-size:16px;margin-bottom:10px;">مهام الأسبوع (${bdFmtDate(weekStart)} - ${bdFmtDate(weekEnd)}) <span style="background:var(--gold);color:#fff;font-size:11px;padding:2px 9px;border-radius:10px;">${visible.length}</span></div>
    ${filterRow}
    ${visible.length? html : '<div class="bd-empty">مفيش حاجة مفتوحة دلوقتي 🎉</div>'}
  `;
}


/* ===== bdRenderGeneral ===== */
function bdRenderGeneral(){
  const dailyTasks = (state.boardTasks||[]).filter(x=>!x.projectId);
  dailyTasks.sort((a,b)=>(a.done-b.done)||(b.createdAt-a.createdAt));
  const islamEntry = bdEnsureSocialEntry('islam', bdSocialDate);
  const basantEntry = bdEnsureSocialEntry('basant', bdSocialDate);
  return `
    <div style="font-weight:900;font-size:16px;margin-bottom:10px;">محتوى السوشيال ميديا (٦ حاجات كل يوم)</div>
    <div class="bd-date-nav">
      <button data-bd-action="social-prev">‹</button>
      <span>${bdSocialDate===bdTodayStr()?'النهاردة':bdFmtDate(bdSocialDate)}</span>
      <button data-bd-action="social-next">›</button>
    </div>
    <div class="bd-social-grid">
      ${bdSocialCard(islamEntry,'إسلام','islam')}
      ${bdSocialCard(basantEntry,'بسنت','basant')}
    </div>
    <div style="font-weight:900;font-size:16px;margin:18px 0 10px;">المهام اليومية / العامة</div>
    ${dailyTasks.length? dailyTasks.map(bdTaskCard).join('') : '<div class="bd-empty">مفيش مهام عامة لسه</div>'}
  `;
}


/* ===== bdEnsureSocialEntry ===== */
function bdEnsureSocialEntry(person,date){
  let e = (state.socialMedia||[]).find(x=>x.person===person && x.date===date);
  if(!e){
    e = {id:uid(), person, date, ideas:['','','','','',''], done:[false,false,false,false,false,false]};
    state.socialMedia.push(e);
    saveState();
  }
  return e;
}


/* ===== bdSocialCard ===== */
function bdSocialCard(entry,label,person){
  const doneCount = entry.done.filter(Boolean).length;
  const pct = Math.round(doneCount/6*100);
  let rows='';
  for(let i=0;i<6;i++){
    rows += `<div class="bd-idea-row">
      <div class="bd-check ${entry.done[i]?'bd-checked':''}" style="width:18px;height:18px;font-size:11px;" data-bd-action="toggle-idea" data-eid="${entry.id}" data-idx="${i}">${entry.done[i]?'✓':''}</div>
      <input type="text" data-bd-action="edit-idea" data-eid="${entry.id}" data-idx="${i}" placeholder="فكرة ستوري ${i+1}" value="${escapeHtml(entry.ideas[i])}" ${entry.done[i]?'disabled':''}>
    </div>`;
  }
  return `<div class="bd-social-card">
    <div style="font-weight:900;margin-bottom:8px;"><span class="bd-badge bd-${person}">${label}</span> ${doneCount}/6</div>
    <div class="bd-progress-bar"><div class="bd-progress-fill" style="width:${pct}%"></div></div>
    ${rows}
  </div>`;
}


/* ===== bdRenderHistory ===== */
function bdRenderHistory(){
  let all = (state.boardTasks||[]).filter(x=>x.done);
  all.sort((a,b)=>(b.completedAt||0)-(a.completedAt||0));
  if(bdHistoryFilter==='islam') all = all.filter(x=>x.createdBy==='islam'||x.assignedTo==='islam');
  if(bdHistoryFilter==='basant') all = all.filter(x=>x.createdBy==='basant'||x.assignedTo==='basant');
  if(bdHistoryFilter==='projects') all = all.filter(x=>x.projectId);
  if(bdHistoryFilter==='general') all = all.filter(x=>!x.projectId);
  return `
    <div style="font-weight:900;font-size:16px;margin-bottom:10px;">السجل</div>
    <div class="bd-filter-row">
      <button data-bd-action="hist-filter" data-v="all" class="${bdHistoryFilter==='all'?'bd-active':''}">الكل</button>
      <button data-bd-action="hist-filter" data-v="general" class="${bdHistoryFilter==='general'?'bd-active':''}">عام</button>
      <button data-bd-action="hist-filter" data-v="projects" class="${bdHistoryFilter==='projects'?'bd-active':''}">مشاريع</button>
      <button data-bd-action="hist-filter" data-v="islam" class="${bdHistoryFilter==='islam'?'bd-active':''}">إسلام</button>
      <button data-bd-action="hist-filter" data-v="basant" class="${bdHistoryFilter==='basant'?'bd-active':''}">بسنت</button>
    </div>
    ${all.length? all.map(bdTaskCard).join('') : '<div class="bd-empty">لسه مفيش حاجة اتعملت</div>'}
  `;
}


/* ===== BD_NB_COLORS ===== */
const BD_NB_COLORS = ['#2E2A2C','#C2547A','#D59663','#6E8B74','#2F6FD6','#E23B3B'];


/* ===== BD_NB_SIZES ===== */
const BD_NB_SIZES = [2,4,8];


/* ===== bdNbTool ===== */
let bdNbTool = 'pen';

/* ===== bdNbColor ===== */
let bdNbColor = BD_NB_COLORS[0];


/* ===== bdNbSize ===== */
let bdNbSize = 4;


/* ===== bdNbFingerDraws ===== */
let bdNbFingerDraws = false;


/* ===== bdNbFull ===== */
let bdNbFull = false;


/* ===== bdNbBusy ===== */
let bdNbBusy = false;

/* ===== bdNbPendingRender ===== */
let bdNbPendingRender = false;


/* ===== bdNbUndo ===== */
let bdNbUndo = [];

/* ===== bdNbSaveTimer ===== */
let bdNbSaveTimer = null;


/* ===== bdNbSaveSoon ===== */
function bdNbSaveSoon(){
  clearTimeout(bdNbSaveTimer);
  bdNbSaveTimer = setTimeout(()=>saveState(), 400);
}


/* ===== bdNbStoreView ===== */
function bdNbStoreView(){ try{ localStorage.setItem('ibtkar-nb-view', JSON.stringify(bdNbView)); }catch(e){} }


/* ===== bdNbParsePoints ===== */
function bdNbParsePoints(n){
  if(n._pts && n._ptsSrc===n.d) return n._pts;
  const a = String(n.d||'').trim().split(/\s+/).map(Number);
  const pts = [];
  for(let i=0;i+2<a.length;i+=3) pts.push([a[i], a[i+1], a[i+2]/100]);
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  pts.forEach(p=>{ if(p[0]<minX)minX=p[0]; if(p[1]<minY)minY=p[1]; if(p[0]>maxX)maxX=p[0]; if(p[1]>maxY)maxY=p[1]; });
  Object.defineProperty(n, '_pts', {value:pts, writable:true, configurable:true, enumerable:false});
  Object.defineProperty(n, '_ptsSrc', {value:n.d, writable:true, configurable:true, enumerable:false});
  Object.defineProperty(n, '_bbox', {value:{minX,minY,maxX,maxY}, writable:true, configurable:true, enumerable:false});
  return pts;
}


/* ===== bdNbPackPoints ===== */
function bdNbPackPoints(pts){
  return pts.map(p=>`${Math.round(p[0]*10)/10} ${Math.round(p[1]*10)/10} ${Math.round(p[2]*100)}`).join(' ');
}


/* ===== bdNbStrokePath ===== */
function bdNbStrokePath(pts, size){
  if(!pts.length) return '';
  const r = p => Math.max(0.35, size * (0.25 + 0.85*p[2]) / 2);
  const f = v => Math.round(v*10)/10;
  const circle = (p, rad) => `M${f(p[0]-rad)} ${f(p[1])}a${f(rad)} ${f(rad)} 0 1 0 ${f(rad*2)} 0a${f(rad)} ${f(rad)} 0 1 0 ${f(-rad*2)} 0`;
  if(pts.length===1) return circle(pts[0], r(pts[0]));
  // light smoothing so the pen's tiny jitters don't show
  const sm = pts.map((p,i)=>{
    if(i===0 || i===pts.length-1) return p;
    const a = pts[i-1], c = pts[i+1];
    return [(a[0]+2*p[0]+c[0])/4, (a[1]+2*p[1]+c[1])/4, (a[2]+2*p[2]+c[2])/4];
  });
  const left = [], right = [];
  for(let i=0;i<sm.length;i++){
    const a = sm[Math.max(0,i-1)], b = sm[Math.min(sm.length-1,i+1)];
    let dx = b[0]-a[0], dy = b[1]-a[1];
    const len = Math.hypot(dx,dy) || 1; dx/=len; dy/=len;
    const w = r(sm[i]);
    left.push([sm[i][0]-dy*w, sm[i][1]+dx*w]);
    right.push([sm[i][0]+dy*w, sm[i][1]-dx*w]);
  }
  let d = `M${f(left[0][0])} ${f(left[0][1])}`;
  for(let i=1;i<left.length;i++) d += `L${f(left[i][0])} ${f(left[i][1])}`;
  for(let i=right.length-1;i>=0;i--) d += `L${f(right[i][0])} ${f(right[i][1])}`;
  d += 'Z' + circle(sm[0], r(sm[0])) + circle(sm[sm.length-1], r(sm[sm.length-1]));
  return d;
}


/* ===== bdNbStrokeSvg ===== */
function bdNbStrokeSvg(n){
  return `<path data-stroke-id="${n.id}" d="${bdNbStrokePath(bdNbParsePoints(n), n.size||4)}" fill="${escapeHtml(n.color||'#2E2A2C')}"/>`;
}


/* ===== bdRenderNotebook ===== */
function bdRenderNotebook(){
  const items = state.notes||[];
  const strokes = items.filter(n=>n.type==='stroke');
  const html = items.filter(n=>n.type!=='stroke').map(n=>{
    if(n.type==='image'){
      return `<div class="bd-note-item bd-image" data-id="${n.id}" style="left:${n.x}px;top:${n.y}px;width:${n.w}px;height:${n.h}px;">
        <img src="${n.dataUrl}" draggable="false">
        <div class="bd-note-drag-handle" data-bd-note-drag="${n.id}"></div>
        <button class="bd-note-del" data-bd-action="delete-note" data-id="${n.id}">×</button>
        <div class="bd-note-resize" data-bd-note-resize="${n.id}"></div>
      </div>`;
    }
    return `<div class="bd-note-item bd-text" data-id="${n.id}" style="left:${n.x}px;top:${n.y}px;width:${n.w}px;height:${n.h}px;">
      <div class="bd-note-drag-handle" data-bd-note-drag="${n.id}"></div>
      <button class="bd-note-del" data-bd-action="delete-note" data-id="${n.id}">×</button>
      <div contenteditable="true" data-bd-note-text="${n.id}" style="margin-top:14px;outline:none;height:calc(100% - 30px);overflow:auto;">${escapeHtml(n.text||'')}</div>
      <div class="bd-note-meta">${bdPersonName(n.createdBy)}</div>
      <div class="bd-note-resize" data-bd-note-resize="${n.id}"></div>
    </div>`;
  }).join('');
  const toolBtn = (tool, label, title) => `<button class="bd-nb-btn ${bdNbTool===tool?'on':''}" data-nb-tool="${tool}" title="${title}">${label}</button>`;
  return `
    ${bdNbFull ? '' : '<div style="font-weight:900;font-size:16px;margin-bottom:10px;">الدفتر</div>'}
    <div class="bd-nb ${bdNbFull?'bd-nb-full':''}" id="bdNb">
      <div class="bd-nb-toolbar">
        ${toolBtn('pen','✏️','قلم')}
        ${toolBtn('eraser','🧽','ممحاة')}
        ${toolBtn('hand','✋','تحريك')}
        <span class="bd-nb-sep"></span>
        ${BD_NB_COLORS.map(c=>`<button class="bd-nb-color ${bdNbColor===c?'on':''}" data-nb-color="${c}" style="background:${c};" title="لون"></button>`).join('')}
        <span class="bd-nb-sep"></span>
        ${BD_NB_SIZES.map(sz=>`<button class="bd-nb-btn bd-nb-size ${bdNbSize===sz?'on':''}" data-nb-size="${sz}" title="سُمك"><span style="width:${sz+3}px;height:${sz+3}px;"></span></button>`).join('')}
        <span class="bd-nb-sep"></span>
        <button class="bd-nb-btn" data-nb-act="undo" title="تراجع">↩️</button>
        <button class="bd-nb-btn ${bdNbFingerDraws?'on':''}" data-nb-act="finger" title="الصباع يرسم">☝️</button>
        <button class="bd-nb-btn" data-nb-act="zoom-in" title="تكبير">＋</button>
        <button class="bd-nb-btn" data-nb-act="zoom-out" title="تصغير">－</button>
        <button class="bd-nb-btn" data-nb-act="fit" title="اعرض كل حاجة">🎯</button>
        <span class="bd-nb-sep"></span>
        <button class="bd-nb-btn" data-bd-action="add-note-text" title="ورقة نص">+ نص</button>
        <button class="bd-nb-btn" data-bd-action="add-note-image" title="صورة">+ صورة</button>
        <button class="bd-nb-btn" data-nb-act="full" title="ملء الشاشة">${bdNbFull ? '✕ قفل' : '⛶'}</button>
        <input type="file" id="bdNotebookImgInput" accept="image/*" style="display:none;">
      </div>
      <div class="bd-nb-viewport" id="bdNotebookWrapper">
        <div class="bd-nb-world" id="bdNotebookCanvas">
          ${html}
          <svg class="bd-nb-ink" id="bdNbInk" width="1" height="1">${strokes.map(bdNbStrokeSvg).join('')}<path id="bdNbLive" d=""/></svg>
        </div>
        <div class="bd-nb-zoom-label" id="bdNbZoomLabel"></div>
      </div>
    </div>
  `;
}


/* ===== bdNbViewportCenterWorld ===== */
function bdNbViewportCenterWorld(){
  const vp = document.getElementById('bdNotebookWrapper');
  const w = vp ? vp.clientWidth : 360, h = vp ? vp.clientHeight : 400;
  return { x:(w/2 - bdNbView.x)/bdNbView.z, y:(h/2 - bdNbView.y)/bdNbView.z };
}


/* ===== bdNextNotePos ===== */
function bdNextNotePos(){
  const c = bdNbViewportCenterWorld();
  const n = (state.notes||[]).filter(x=>x.type!=='stroke').length % 5;
  return {x: Math.round(c.x - 85 + n*14), y: Math.round(c.y - 65 + n*14)};
}


/* ===== bdAddTextNote ===== */
function bdAddTextNote(){
  const pos = bdNextNotePos();
  state.notes.push({id:uid(), type:'text', text:'', x:pos.x, y:pos.y, w:170, h:130, createdBy:bdWhoami, createdAt:Date.now()});
  saveState(); bdRender();
}


/* ===== bdAddImageNoteFile ===== */
async function bdAddImageNoteFile(file){
  const dataUrl = await resizeImageFile(file, 640, 0.72);
  if(!dataUrl){ showToast('حصلت مشكلة في تحميل الصورة، جرب تاني'); return; }
  const pos = bdNextNotePos();
  state.notes.push({id:uid(), type:'image', dataUrl:dataUrl, x:pos.x, y:pos.y, w:170, h:170, createdBy:bdWhoami, createdAt:Date.now()});
  saveState(); bdRender();
}


/* ===== bdDeleteNote ===== */
function bdDeleteNote(id){
  const idx = state.notes.findIndex(x=>x.id===id);
  if(idx===-1) return;
  const removed = state.notes[idx];
  state.notes.splice(idx,1);
  saveState(); bdRender();
  showUndoToast('اتمسحت الورقة', async ()=>{
    state.notes.splice(idx,0,removed);
    await saveState(); bdRender();
  });
}


/* ===== bdUpdateNoteText ===== */
function bdUpdateNoteText(id,text){ const n=(state.notes||[]).find(x=>x.id===id); if(!n) return; n.text=text; saveState(); }


/* ===== bdNbUndoLast ===== */
function bdNbUndoLast(){
  const a = bdNbUndo.pop();
  if(!a){ showToast('مفيش حاجة ترجع فيها'); return; }
  if(a.type==='add'){
    state.notes = (state.notes||[]).filter(n=>n.id!==a.id);
  } else if(a.type==='erase'){
    a.items.slice().sort((x,y)=>x.idx-y.idx).forEach(({idx,item})=> state.notes.splice(Math.min(idx, state.notes.length), 0, item));
  }
  saveState(); bdRender();
}


/* ===== bdNbFitAll ===== */
function bdNbFitAll(){
  const vp = document.getElementById('bdNotebookWrapper');
  const items = state.notes||[];
  if(!vp || !items.length){ bdNbView = {x:20,y:20,z:1}; return; }
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  items.forEach(n=>{
    let b;
    if(n.type==='stroke'){ bdNbParsePoints(n); b = n._bbox; }
    else b = {minX:n.x, minY:n.y, maxX:n.x+n.w, maxY:n.y+n.h};
    if(!isFinite(b.minX)) return;
    minX=Math.min(minX,b.minX); minY=Math.min(minY,b.minY); maxX=Math.max(maxX,b.maxX); maxY=Math.max(maxY,b.maxY);
  });
  if(!isFinite(minX)){ bdNbView = {x:20,y:20,z:1}; return; }
  const pad = 30, w = vp.clientWidth, h = vp.clientHeight;
  const z = Math.max(0.1, Math.min(2, Math.min((w-pad*2)/Math.max(1,maxX-minX), (h-pad*2)/Math.max(1,maxY-minY))));
  bdNbView = { z, x: (w - (maxX-minX)*z)/2 - minX*z, y: (h - (maxY-minY)*z)/2 - minY*z };
}


/* ===== bdNbExitFullscreen ===== */
function bdNbExitFullscreen(){
  if(!bdNbFull || currentView!=='board' || bdCurrentTab!=='notebook') return false;
  bdNbFull = false; document.body.classList.remove('bd-nb-lock'); bdRender();
  return true;
}


/* ===== bdAttachNotebookHandlers ===== */
function bdAttachNotebookHandlers(){
  const vp = document.getElementById('bdNotebookWrapper');
  const world = document.getElementById('bdNotebookCanvas');
  const ink = document.getElementById('bdNbInk');
  const live = document.getElementById('bdNbLive');
  const root = document.getElementById('bdNb');
  if(!vp || !world || !ink || !root) return;
  document.body.classList.toggle('bd-nb-lock', bdNbFull);

  function applyView(){
    const v = bdNbView;
    world.style.transform = `translate(${v.x}px,${v.y}px) scale(${v.z})`;
    const g = 28*v.z;
    vp.style.backgroundSize = `${g}px ${g}px`;
    vp.style.backgroundPosition = `${v.x}px ${v.y}px`;
    const lbl = document.getElementById('bdNbZoomLabel');
    if(lbl) lbl.textContent = Math.round(v.z*100) + '%';
  }
  applyView();
  function zoomAt(sx, sy, newZ){
    newZ = Math.max(0.1, Math.min(6, newZ));
    const wx = (sx - bdNbView.x)/bdNbView.z, wy = (sy - bdNbView.y)/bdNbView.z;
    bdNbView = { z:newZ, x: sx - wx*newZ, y: sy - wy*newZ };
    applyView(); bdNbStoreView();
  }
  function toLocal(e){ const r = vp.getBoundingClientRect(); return {x:e.clientX-r.left, y:e.clientY-r.top}; }
  function toWorld(e){ const l = toLocal(e); return {x:(l.x-bdNbView.x)/bdNbView.z, y:(l.y-bdNbView.y)/bdNbView.z}; }

  // ---- toolbar
  root.querySelectorAll('[data-nb-tool]').forEach(b=>b.addEventListener('click',()=>{ bdNbTool=b.dataset.nbTool; bdRender(); }));
  root.querySelectorAll('[data-nb-color]').forEach(b=>b.addEventListener('click',()=>{ bdNbColor=b.dataset.nbColor; if(bdNbTool!=='pen') bdNbTool='pen'; bdRender(); }));
  root.querySelectorAll('[data-nb-size]').forEach(b=>b.addEventListener('click',()=>{ bdNbSize=Number(b.dataset.nbSize); if(bdNbTool!=='pen') bdNbTool='pen'; bdRender(); }));
  root.querySelectorAll('[data-nb-act]').forEach(b=>b.addEventListener('click',()=>{
    const act = b.dataset.nbAct;
    if(act==='undo') bdNbUndoLast();
    else if(act==='finger'){ bdNbFingerDraws=!bdNbFingerDraws; showToast(bdNbFingerDraws ? '☝️ الصباع بقى بيرسم — صباعين للتحريك' : '☝️ الصباع بيحرّك الدفتر — القلم بس اللي بيرسم'); bdRender(); }
    else if(act==='zoom-in') zoomAt(vp.clientWidth/2, vp.clientHeight/2, bdNbView.z*1.25);
    else if(act==='zoom-out') zoomAt(vp.clientWidth/2, vp.clientHeight/2, bdNbView.z/1.25);
    else if(act==='fit'){ bdNbFitAll(); applyView(); bdNbStoreView(); }
    else if(act==='full'){ bdNbFull=!bdNbFull; bdRender(); }
  }));
  const imgInput = document.getElementById('bdNotebookImgInput');
  if(imgInput){
    imgInput.addEventListener('change',(ev)=>{
      const f = ev.target.files[0];
      if(f) bdAddImageNoteFile(f);
      ev.target.value='';
    });
  }
  const addTextBtn = root.querySelector('[data-bd-action="add-note-text"]');
  if(addTextBtn) addTextBtn.addEventListener('click', bdAddTextNote);
  const addImgBtn = root.querySelector('[data-bd-action="add-note-image"]');
  if(addImgBtn) addImgBtn.addEventListener('click', ()=>{ imgInput.click(); });

  // ---- notes (text / image): delete, edit, drag, resize — all in world coordinates
  world.querySelectorAll('[data-bd-action="delete-note"]').forEach(el=>el.addEventListener('click',()=>bdDeleteNote(el.dataset.id)));
  world.querySelectorAll('[data-bd-note-text]').forEach(el=>{
    el.addEventListener('blur',()=>bdUpdateNoteText(el.dataset.bdNoteText, el.innerText));
  });
  world.querySelectorAll('[data-bd-note-drag]').forEach(handle=>{
    handle.addEventListener('pointerdown',(e)=>{
      if(e.pointerType==='pen' && bdNbTool!=='hand') return; // the pen keeps drawing over notes
      e.preventDefault(); e.stopPropagation();
      const id = handle.dataset.bdNoteDrag;
      const n = state.notes.find(x=>x.id===id); if(!n) return;
      const start = toWorld(e);
      const offX = start.x-n.x, offY = start.y-n.y;
      bdNbBusy = true;
      function move(ev){
        const p = toWorld(ev);
        n.x = Math.round(p.x-offX); n.y = Math.round(p.y-offY);
        const el = world.querySelector(`.bd-note-item[data-id="${id}"]`);
        if(el){ el.style.left=n.x+'px'; el.style.top=n.y+'px'; }
      }
      function up(){ document.removeEventListener('pointermove',move); document.removeEventListener('pointerup',up); document.removeEventListener('pointercancel',up); bdNbEndBusy(); saveState(); }
      document.addEventListener('pointermove',move);
      document.addEventListener('pointerup',up);
      document.addEventListener('pointercancel',up);
    });
  });
  world.querySelectorAll('[data-bd-note-resize]').forEach(handle=>{
    handle.addEventListener('pointerdown',(e)=>{
      if(e.pointerType==='pen' && bdNbTool!=='hand') return;
      e.preventDefault(); e.stopPropagation();
      const id = handle.dataset.bdNoteResize;
      const n = state.notes.find(x=>x.id===id); if(!n) return;
      const startX=e.clientX, startY=e.clientY, startW=n.w, startH=n.h;
      bdNbBusy = true;
      function move(ev){
        const dx = (startX-ev.clientX)/bdNbView.z, dy = (ev.clientY-startY)/bdNbView.z;
        n.w = Math.round(Math.max(80,startW+dx)); n.h = Math.round(Math.max(60,startH+dy));
        const el = world.querySelector(`.bd-note-item[data-id="${id}"]`);
        if(el){ el.style.width=n.w+'px'; el.style.height=n.h+'px'; }
      }
      function up(){ document.removeEventListener('pointermove',move); document.removeEventListener('pointerup',up); document.removeEventListener('pointercancel',up); bdNbEndBusy(); saveState(); }
      document.addEventListener('pointermove',move);
      document.addEventListener('pointerup',up);
      document.addEventListener('pointercancel',up);
    });
  });

  // ---- drawing / erasing / panning / pinch-zoom on the board itself
  const touches = new Map();   // active finger pointers (for pan & pinch)
  let pinch = null;            // {d0, z0, wx, wy}
  let pan = null;              // {id, sx, sy, x0, y0}
  let stroke = null;           // {id(pointerId), pts:[[x,y,p]]}
  let erase = null;            // {id, removed:[{idx,item}]}
  let lastPenAt = 0;
  let raf = 0;

  function isEraseEvent(e){
    return bdNbTool==='eraser' || (e.pointerType==='pen' && ((e.buttons & 2) || (e.buttons & 32) || e.button===5));
  }
  function drawsWith(e){
    if(bdNbTool==='hand') return false;
    if(e.pointerType==='pen' || e.pointerType==='mouse') return e.pointerType==='pen' || e.button===0;
    return bdNbFingerDraws || bdNbTool==='eraser'; // touch
  }
  function addPoint(e){
    const w = toWorld(e);
    const p = e.pointerType==='pen' ? (e.pressure || 0.5) : 0.5;
    const last = stroke.pts[stroke.pts.length-1];
    if(last && Math.hypot(w.x-last[0], w.y-last[1]) < 0.6/bdNbView.z) return;
    stroke.pts.push([w.x, w.y, p]);
  }
  function drawLive(){
    raf = 0;
    if(!stroke) return;
    live.setAttribute('d', bdNbStrokePath(stroke.pts, bdNbSize));
  }
  function eraseAt(e){
    const w = toWorld(e);
    const rad = 10/bdNbView.z;
    for(let i=(state.notes||[]).length-1;i>=0;i--){
      const n = state.notes[i];
      if(n.type!=='stroke') continue;
      const pts = bdNbParsePoints(n), b = n._bbox, pad = rad + (n.size||4);
      if(w.x < b.minX-pad || w.x > b.maxX+pad || w.y < b.minY-pad || w.y > b.maxY+pad) continue;
      const hitR = rad + (n.size||4)/2;
      let hit = false;
      for(let k=0;k<pts.length && !hit;k++){
        const a = pts[k], c = pts[Math.min(k+1, pts.length-1)];
        const dx=c[0]-a[0], dy=c[1]-a[1], L=dx*dx+dy*dy;
        const t = L ? Math.max(0, Math.min(1, ((w.x-a[0])*dx + (w.y-a[1])*dy)/L)) : 0;
        if(Math.hypot(w.x-(a[0]+t*dx), w.y-(a[1]+t*dy)) <= hitR) hit = true;
      }
      if(hit){
        erase.removed.push({idx:i, item:n});
        state.notes.splice(i,1);
        const el = ink.querySelector(`[data-stroke-id="${n.id}"]`);
        if(el) el.remove();
      }
    }
  }

  vp.addEventListener('pointerdown',(e)=>{
    if(e.target.closest('.bd-note-del, .bd-note-resize, .bd-note-drag-handle') && !(e.pointerType==='pen' && bdNbTool!=='hand')) return;
    if(e.pointerType==='pen') lastPenAt = Date.now();
    // palm rejection: a finger landing while the pen is in use never draws or moves anything
    if(e.pointerType==='touch' && (stroke || erase || Date.now()-lastPenAt < 500)) return;
    const onEditableNote = e.target.closest('[contenteditable="true"]');
    if(e.pointerType==='touch'){
      touches.set(e.pointerId, toLocal(e));
      if(touches.size===2){
        // second finger: switch whatever the first finger was doing into pinch-zoom
        if(stroke && stroke.id!==undefined){ stroke = null; live.setAttribute('d',''); }
        pan = null;
        const [a,b] = [...touches.values()];
        const mid = {x:(a.x+b.x)/2, y:(a.y+b.y)/2};
        pinch = { d0: Math.hypot(a.x-b.x, a.y-b.y) || 1, z0: bdNbView.z, wx:(mid.x-bdNbView.x)/bdNbView.z, wy:(mid.y-bdNbView.y)/bdNbView.z };
        bdNbBusy = true;
        e.preventDefault();
        return;
      }
      if(onEditableNote && !bdNbFingerDraws) return; // let the finger type in the note
    }
    if(onEditableNote && e.pointerType==='mouse' && bdNbTool!=='eraser') return;
    if(touches.size>1) return;
    e.preventDefault();
    try{ vp.setPointerCapture(e.pointerId); }catch(err){}
    bdNbBusy = true;
    if(drawsWith(e) && isEraseEvent(e)){
      erase = {id:e.pointerId, removed:[]};
      eraseAt(e);
    } else if(drawsWith(e)){
      stroke = {id:e.pointerId, pts:[]};
      live.setAttribute('fill', bdNbColor);
      addPoint(e); drawLive();
    } else {
      const l = toLocal(e);
      pan = {id:e.pointerId, sx:l.x, sy:l.y, x0:bdNbView.x, y0:bdNbView.y};
    }
  });
  vp.addEventListener('pointermove',(e)=>{
    if(e.pointerType==='touch' && touches.has(e.pointerId)) touches.set(e.pointerId, toLocal(e));
    if(pinch && touches.size>=2){
      const [a,b] = [...touches.values()];
      const mid = {x:(a.x+b.x)/2, y:(a.y+b.y)/2};
      const z = Math.max(0.1, Math.min(6, pinch.z0 * Math.hypot(a.x-b.x, a.y-b.y)/pinch.d0));
      bdNbView = { z, x: mid.x - pinch.wx*z, y: mid.y - pinch.wy*z };
      applyView();
      return;
    }
    if(stroke && e.pointerId===stroke.id){
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      (evs.length ? evs : [e]).forEach(addPoint);
      if(!raf) raf = requestAnimationFrame(drawLive);
      if(e.pointerType==='pen') lastPenAt = Date.now();
    } else if(erase && e.pointerId===erase.id){
      eraseAt(e);
      if(e.pointerType==='pen') lastPenAt = Date.now();
    } else if(pan && e.pointerId===pan.id){
      const l = toLocal(e);
      bdNbView = { z:bdNbView.z, x: pan.x0 + (l.x-pan.sx), y: pan.y0 + (l.y-pan.sy) };
      applyView();
    }
  });
  function finish(e){
    if(e.pointerType==='touch'){
      touches.delete(e.pointerId);
      if(pinch && touches.size<2){ pinch = null; bdNbStoreView(); if(!touches.size) bdNbEndBusy(); return; }
    }
    if(stroke && e.pointerId===stroke.id){
      if(raf){ cancelAnimationFrame(raf); raf = 0; }
      const pts = stroke.pts;
      stroke = null;
      if(pts.length){
        const n = { id:uid(), type:'stroke', d:bdNbPackPoints(pts), color:bdNbColor, size:bdNbSize, createdBy:bdWhoami, createdAt:Date.now() };
        state.notes.push(n);
        bdNbUndo.push({type:'add', id:n.id});
        live.insertAdjacentHTML('beforebegin', bdNbStrokeSvg(n));
        bdNbSaveSoon();
      }
      live.setAttribute('d','');
      lastPenAt = e.pointerType==='pen' ? Date.now() : lastPenAt;
    } else if(erase && e.pointerId===erase.id){
      if(erase.removed.length){ bdNbUndo.push({type:'erase', items:erase.removed}); bdNbSaveSoon(); }
      erase = null;
    } else if(pan && e.pointerId===pan.id){
      pan = null; bdNbStoreView();
    }
    if(!stroke && !erase && !pan && !pinch) bdNbEndBusy();
  }
  vp.addEventListener('pointerup', finish);
  vp.addEventListener('pointercancel', finish);
  vp.addEventListener('wheel',(e)=>{
    e.preventDefault();
    const l = toLocal(e);
    if(e.ctrlKey || e.metaKey) zoomAt(l.x, l.y, bdNbView.z * Math.exp(-e.deltaY*0.01));
    else { bdNbView = { z:bdNbView.z, x:bdNbView.x - e.deltaX, y:bdNbView.y - e.deltaY }; applyView(); bdNbStoreView(); }
  }, {passive:false});
}


/* ===== bdNbEndBusy ===== */
function bdNbEndBusy(){
  bdNbBusy = false;
  if(bdNbPendingRender){ bdNbPendingRender = false; bdRender(); }
}


/* ===== bdIdeaPlatformFilter ===== */
let bdIdeaPlatformFilter = 'all';


/* ===== bdIdeaCategoryFilter ===== */
let bdIdeaCategoryFilter = 'all';


/* ===== bdIdeaCard ===== */
function bdIdeaCard(idea){
  const plat = idea.link ? detectIdeaPlatform(idea.link) : null;
  return `<div class="bd-card">
    <div class="bd-card-actions">
      <button data-bd-action="edit-idea-entry" data-id="${idea.id}">✏️</button>
      <button data-bd-action="delete-idea" data-id="${idea.id}">×</button>
    </div>
    ${idea.note ? `<div class="bd-task-text" style="margin-top:4px;">${escapeHtml(idea.note)}</div>` : ''}
    <div class="bd-meta-row">
      ${idea.category ? `<span class="bd-badge bd-outline">📌 ${escapeHtml(idea.category)}</span>` : ''}
      ${plat ? `<span class="bd-badge bd-outline">${plat.icon} ${plat.label}</span>` : ''}
      <span class="bd-badge bd-outline">سجّلها: ${bdPersonName(idea.createdBy)}</span>
      <span class="bd-badge bd-outline" style="opacity:0.5;font-weight:500;">🕓 ${bdFmtCreated(idea.createdAt)}</span>
    </div>
    ${idea.link ? `<div class="bd-link-row"><a href="${escapeHtml(idea.link)}" target="_blank" rel="noopener">🔗 فتح اللينك</a></div>` : ''}
    ${bdAttachHtml(idea.attachments)}
  </div>`;
}


/* ===== bdRenderIdeas ===== */
function bdRenderIdeas(){
  let ideas = (state.ideas||[]).slice().sort((a,b)=>b.createdAt-a.createdAt);
  if(bdIdeaCategoryFilter!=='all') ideas = ideas.filter(i=>i.category===bdIdeaCategoryFilter);
  if(bdIdeaPlatformFilter!=='all'){
    ideas = ideas.filter(i=>{
      const plat = i.link ? detectIdeaPlatform(i.link) : null;
      if(bdIdeaPlatformFilter==='none') return !i.link;
      return plat && plat.label===bdIdeaPlatformFilter;
    });
  }
  const platforms = ['فيسبوك','إنستجرام','تيك توك','يوتيوب','بينتريست','لينك'];
  const filterRow = `
    <div class="bd-filter-row">
      <button data-bd-action="idea-cat-filter" data-v="all" class="${bdIdeaCategoryFilter==='all'?'bd-active':''}">كل التصنيفات</button>
      ${getIdeaCategories().map(c=>`<button data-bd-action="idea-cat-filter" data-v="${escapeHtml(c)}" class="${bdIdeaCategoryFilter===c?'bd-active':''}">${escapeHtml(c)}</button>`).join('')}
    </div>
    <div class="bd-filter-row">
      <button data-bd-action="idea-plat-filter" data-v="all" class="${bdIdeaPlatformFilter==='all'?'bd-active':''}">كل المصادر</button>
      ${platforms.map(p=>`<button data-bd-action="idea-plat-filter" data-v="${p}" class="${bdIdeaPlatformFilter===p?'bd-active':''}">${p}</button>`).join('')}
      <button data-bd-action="idea-plat-filter" data-v="none" class="${bdIdeaPlatformFilter==='none'?'bd-active':''}">بدون لينك</button>
    </div>`;
  return `
    <div style="font-weight:900;font-size:16px;margin-bottom:10px;">💡 أفكار وإلهام <span style="background:var(--gold);color:#fff;font-size:11px;padding:2px 9px;border-radius:10px;">${(state.ideas||[]).length}</span></div>
    <button type="button" class="btn btn-gold btn-sm btn-full" style="margin-bottom:12px;" onclick="bdOpenIdeaForm()">+ إضافة فكرة</button>
    ${filterRow}
    ${ideas.length? ideas.map(bdIdeaCard).join('') : '<div class="bd-empty">مفيش أفكار متسجّلة بالفلتر ده</div>'}
  `;
}


/* ===== bdAttachIdeasHandlers ===== */
function bdAttachIdeasHandlers(){
  const el = document.getElementById('bd-content');
  if(!el) return;
  el.querySelectorAll('[data-bd-action="idea-cat-filter"]').forEach(x=>x.addEventListener('click',()=>{bdIdeaCategoryFilter=x.dataset.v;bdRender();}));
  el.querySelectorAll('[data-bd-action="idea-plat-filter"]').forEach(x=>x.addEventListener('click',()=>{bdIdeaPlatformFilter=x.dataset.v;bdRender();}));
  el.querySelectorAll('[data-bd-action="delete-idea"]').forEach(x=>x.addEventListener('click',()=>bdDeleteIdea(x.dataset.id)));
  el.querySelectorAll('[data-bd-action="edit-idea-entry"]').forEach(x=>x.addEventListener('click',()=>{
    const idea=(state.ideas||[]).find(y=>y.id===x.dataset.id); if(idea) bdOpenIdeaForm(idea);
  }));
}


/* ===== bdDeleteIdea ===== */
async function bdDeleteIdea(id){
  const idx = state.ideas.findIndex(x=>x.id===id);
  if(idx===-1) return;
  const removed = state.ideas[idx];
  state.ideas.splice(idx,1);
  saveState(); bdRender();
  showUndoToast('اتمسحت الفكرة', async ()=>{
    state.ideas.splice(idx,0,removed);
    await saveState(); bdRender();
  });
}


/* ===== bdOpenIdeaForm ===== */
function bdOpenIdeaForm(idea){
  const catOptions = getIdeaCategories().map(c=>`<option value="${escapeHtml(c)}" ${idea&&idea.category===c?'selected':''}>${escapeHtml(c)}</option>`).join('');
  document.getElementById('bd-modal-root').innerHTML = `
    <div class="bd-overlay" id="bdOverlayBg">
      <div class="bd-sheet">
        <h2 style="margin:0 0 14px;font-size:16px;font-weight:900;">${idea?'تعديل الفكرة':'إضافة فكرة'}</h2>
        <div class="bd-field"><label>لينك (اختياري)</label><input type="url" id="bdIdeaLink" placeholder="لينك ريل/بوست/فيديو لو موجود" value="${idea&&idea.link?escapeHtml(idea.link):''}"></div>
        <div class="bd-field"><label>ملاحظة</label><textarea id="bdIdeaNote" placeholder="اكتب أي حاجة — نوته، رقم تليفون، اسم محل، وصف...">${idea?escapeHtml(idea.note||''):''}</textarea></div>
        <div class="bd-field"><label>التصنيف</label>
          <select id="bdIdeaCategory"><option value="">— بدون —</option>${catOptions}</select>
        </div>
        <div class="bd-field"><label>صورة / سكرين شوت (اختياري)</label>
          <input type="file" id="bdIdeaAttachInput" accept="image/*,application/pdf" multiple>
          <div class="bd-attach-preview" id="bdIdeaAttachList"></div>
        </div>
        <div class="bd-sheet-actions">
          <button class="btn btn-ghost btn-full" id="bdIdeaCancel">إلغاء</button>
          <button class="btn btn-primary btn-full" id="bdIdeaSave">حفظ</button>
        </div>
      </div>
    </div>`;
  document.getElementById('bdOverlayBg').addEventListener('click',(e)=>{ if(e.target.id==='bdOverlayBg') bdCloseModal(); });
  let attachments = idea&&idea.attachments? [...idea.attachments] : [];
  bdWireAttachField('bdIdeaAttachInput','bdIdeaAttachList',attachments);
  document.getElementById('bdIdeaCancel').addEventListener('click', bdCloseModal);
  document.getElementById('bdIdeaSave').addEventListener('click', async ()=>{
    const link = document.getElementById('bdIdeaLink').value.trim() || null;
    const note = document.getElementById('bdIdeaNote').value.trim();
    const category = document.getElementById('bdIdeaCategory').value || null;
    if(!link && !note && !attachments.length){ showToast('محتاج تحط لينك أو ملاحظة أو صورة على الأقل'); return; }
    if(idea){
      idea.link = link; idea.note = note; idea.category = category; idea.attachments = attachments;
    } else {
      state.ideas.push({ id: uid(), link, note, category, attachments, createdBy: bdWhoami, createdAt: Date.now() });
    }
    await saveState();
    bdCloseModal();
    bdRender();
  });
}


/* ===== bdAttachHandlers ===== */
function bdAttachHandlers(){
  const el = document.getElementById('bd-content');
  if(!el) return;
  el.querySelectorAll('[data-bd-action="toggle-task"]').forEach(x=>x.addEventListener('click',()=>bdToggleTask(x.dataset.id)));
  el.querySelectorAll('[data-bd-action="cycle-stage"]').forEach(x=>x.addEventListener('click',(ev)=>{ev.stopPropagation();bdCycleStage(x.dataset.id);}));
  el.querySelectorAll('[data-bd-action="delete-task"]').forEach(x=>x.addEventListener('click',()=>bdDeleteTask(x.dataset.id)));
  el.querySelectorAll('[data-bd-action="edit-task"]').forEach(x=>x.addEventListener('click',()=>{
    const t=(state.boardTasks||[]).find(y=>y.id===x.dataset.id); if(t) bdOpenTaskModal({editTask:t});
  }));
  el.querySelectorAll('[data-bd-action="home-filter"]').forEach(x=>x.addEventListener('click',()=>{bdHomeTypeFilter=x.dataset.v;bdRender();}));
  el.querySelectorAll('[data-bd-action="hist-filter"]').forEach(x=>x.addEventListener('click',()=>{bdHistoryFilter=x.dataset.v;bdRender();}));
  el.querySelectorAll('[data-bd-action="social-prev"]').forEach(x=>x.addEventListener('click',()=>{bdSocialDate=bdAddDays(bdSocialDate,-1);bdRender();}));
  el.querySelectorAll('[data-bd-action="social-next"]').forEach(x=>x.addEventListener('click',()=>{bdSocialDate=bdAddDays(bdSocialDate,1);bdRender();}));
  el.querySelectorAll('[data-bd-action="toggle-idea"]').forEach(x=>x.addEventListener('click',()=>bdToggleIdea(x.dataset.eid,+x.dataset.idx)));
  el.querySelectorAll('[data-bd-action="edit-idea"]').forEach(x=>x.addEventListener('change',()=>bdEditIdea(x.dataset.eid,+x.dataset.idx,x.value)));
}


/* ===== bdToggleTask ===== */
function bdToggleTask(id){
  const t=(state.boardTasks||[]).find(x=>x.id===id); if(!t) return;
  t.done=!t.done; t.completedAt=t.done?Date.now():null;
  t.stage = t.done ? 'done' : (t.stage==='done'?'in_progress':(t.stage||'not_started'));
  saveState(); bdRender();
}


/* ===== bdCycleStage ===== */
function bdCycleStage(id){
  const t=(state.boardTasks||[]).find(x=>x.id===id); if(!t) return;
  t.stage = bdNextStage(t.stage);
  t.done = t.stage==='done';
  t.completedAt = t.done?Date.now():null;
  saveState(); bdRender();
}


/* ===== bdDeleteTask ===== */
function bdDeleteTask(id){
  const idx = state.boardTasks.findIndex(x=>x.id===id);
  if(idx===-1) return;
  const removed = state.boardTasks[idx];
  state.boardTasks.splice(idx,1);
  saveState(); bdRender();
  showUndoToast('اتمسحت المهمة', async ()=>{
    state.boardTasks.splice(idx,0,removed);
    await saveState(); bdRender();
  });
}


/* ===== bdToggleIdea ===== */
function bdToggleIdea(eid,idx){ const e=(state.socialMedia||[]).find(x=>x.id===eid); if(!e) return; e.done[idx]=!e.done[idx]; saveState(); bdRender(); }


/* ===== bdEditIdea ===== */
function bdEditIdea(eid,idx,val){ const e=(state.socialMedia||[]).find(x=>x.id===eid); if(!e) return; e.ideas[idx]=val; saveState(); }


/* ===== bdOpenTaskModal ===== */
function bdOpenTaskModal({projectId, editTask}={}){
  const t = editTask || null;
  const fixedProject = !!(t ? t.projectId : projectId);
  const projectOptions = (state.projects||[]).map(p=>`<option value="${p.id}" ${(t?t.projectId:projectId)===p.id?'selected':''}>${escapeHtml(p.name)}</option>`).join('');
  document.getElementById('bd-modal-root').innerHTML = `
    <div class="bd-overlay" id="bdOverlayBg">
      <div class="bd-sheet">
        <h2 style="margin:0 0 14px;font-size:16px;font-weight:900;">${t?'تعديل المهمة':'مهمة جديدة'}</h2>
        <div class="bd-field"><label>المهمة <span class="req-star">*</span></label><textarea id="bdTmText" placeholder="اكتب المهمة هنا">${t?escapeHtml(t.text):''}</textarea></div>
        <div class="bd-field"><label>ربط بمشروع (اختياري)</label>
          <select id="bdTmProject" ${fixedProject?'disabled':''}>
            <option value="">— بدون مشروع —</option>
            ${projectOptions}
          </select>
        </div>
        <div class="bd-field"><label>مطلوب من</label>
          <div class="bd-pill-select" id="bdTmAssign">
            <button data-v="islam" class="${t&&t.assignedTo==='islam'?'bd-sel':''}">إسلام</button>
            <button data-v="basant" class="${t&&t.assignedTo==='basant'?'bd-sel':''}">بسنت</button>
          </div>
        </div>
        <div class="bd-field"><label>تاريخ التسليم (اختياري)</label><input type="date" id="bdTmDate" value="${t&&t.dueDate?t.dueDate:''}"></div>
        <div class="bd-check-line">
          <div class="bd-check ${t&&t.today?'bd-checked':''}" id="bdTmToday" style="width:18px;height:18px;">${t&&t.today?'✓':''}</div>
          <span>مطلوبة النهاردة (Priority)</span>
        </div>
        <div class="bd-field"><label>مرحلة المهمة</label>
          <div class="bd-pill-select" id="bdTmStage">
            <button data-v="not_started" class="${(!t)||(t&&t.stage==='not_started')?'bd-sel':''}">لسه ما بدأش</button>
            <button data-v="in_progress" class="${t&&t.stage==='in_progress'?'bd-sel':''}">شغال عليها</button>
            <button data-v="blocked" class="${t&&t.stage==='blocked'?'bd-sel':''}">واقفة</button>
          </div>
        </div>
        <div class="bd-field"><label>نوع النشاط</label>
          <div class="bd-pill-select" id="bdTmType">
            ${BD_TYPE_META.filter(m=>m.key!=='none').map(m=>`<button data-v="${m.key}" class="${t&&t.activityType===m.key?'bd-sel':''}">${m.label}</button>`).join('')}
          </div>
        </div>
        <div class="bd-field"><label>رقم تليفون (اختياري)</label><input type="tel" id="bdTmPhone" value="${t&&t.phone?escapeHtml(t.phone):''}"></div>
        <div class="bd-field"><label>لينك (اختياري)</label><input type="url" id="bdTmLink" value="${t&&t.link?escapeHtml(t.link):''}"></div>
        <div class="bd-field"><label>مرفقات (صور / فاتورة)</label>
          <input type="file" id="bdTmAttachInput" accept="image/*,application/pdf" multiple>
          <div class="bd-attach-preview" id="bdTmAttachList"></div>
        </div>
        <div class="bd-sheet-actions">
          <button class="btn btn-ghost btn-full" id="bdTmCancel">إلغاء</button>
          <button class="btn btn-primary btn-full" id="bdTmSave">حفظ</button>
        </div>
      </div>
    </div>`;
  document.getElementById('bdOverlayBg').addEventListener('click',(e)=>{ if(e.target.id==='bdOverlayBg') bdCloseModal(); });

  let assign = t?t.assignedTo:null;
  let type = t?t.activityType:null;
  let todayFlag = t?!!t.today:false;
  let stage = t?(t.stage||'not_started'):'not_started';
  let attachments = t&&t.attachments? [...t.attachments] : [];
  bdWireAttachField('bdTmAttachInput','bdTmAttachList',attachments);

  document.querySelectorAll('#bdTmAssign button').forEach(b=>b.addEventListener('click',()=>{
    document.querySelectorAll('#bdTmAssign button').forEach(x=>x.classList.remove('bd-sel'));
    b.classList.add('bd-sel'); assign=b.dataset.v;
  }));
  document.querySelectorAll('#bdTmStage button').forEach(b=>b.addEventListener('click',()=>{
    document.querySelectorAll('#bdTmStage button').forEach(x=>x.classList.remove('bd-sel'));
    b.classList.add('bd-sel'); stage=b.dataset.v;
  }));
  document.querySelectorAll('#bdTmType button').forEach(b=>b.addEventListener('click',()=>{
    const already = b.classList.contains('bd-sel');
    document.querySelectorAll('#bdTmType button').forEach(x=>x.classList.remove('bd-sel'));
    if(!already){ b.classList.add('bd-sel'); type=b.dataset.v; } else { type=null; }
  }));
  document.getElementById('bdTmToday').addEventListener('click',(e)=>{
    todayFlag=!todayFlag;
    e.target.classList.toggle('bd-checked',todayFlag);
    e.target.textContent = todayFlag?'✓':'';
  });
  document.getElementById('bdTmCancel').addEventListener('click',bdCloseModal);
  document.getElementById('bdTmSave').addEventListener('click',()=>{
    const text = document.getElementById('bdTmText').value.trim();
    if(!text) return;
    const chosenProjectId = fixedProject ? (t?t.projectId:projectId) : (document.getElementById('bdTmProject').value || null);
    const phoneVal = document.getElementById('bdTmPhone').value.trim() || null;
    const linkVal = document.getElementById('bdTmLink').value.trim() || null;
    const dueDateVal = document.getElementById('bdTmDate').value || null;
    if(t){
      t.text=text; t.projectId=chosenProjectId; t.assignedTo=assign; t.phone=phoneVal; t.link=linkVal;
      t.activityType=type; t.dueDate=dueDateVal; t.today=todayFlag; t.stage=stage;
      t.done = stage==='done'; t.completedAt = t.done?(t.completedAt||Date.now()):null;
      t.attachments = attachments;
    } else {
      state.boardTasks.push({
        id:uid(), projectId:chosenProjectId, text, assignedTo:assign, createdBy:bdWhoami,
        phone:phoneVal, link:linkVal, activityType:type, dueDate:dueDateVal, today:todayFlag,
        stage:stage, attachments:attachments, done:false, completedAt:null, createdAt:Date.now()
      });
    }
    saveState(); bdCloseModal(); bdRender();
    if(document.getElementById('overlay-project-tasks')?.classList.contains('show')) bdRenderProjectTasksModal();
  });
}


/* ===== bdRenderProjectTasksModal ===== */
function bdRenderProjectTasksModal(){
  const tasks = (state.boardTasks||[]).filter(x=>x.projectId===bdProjectFilterId);
  tasks.sort((a,b)=>(a.done-b.done)||(b.createdAt-a.createdAt));
  document.getElementById('bd-project-tasks-list').innerHTML = tasks.length? tasks.map(bdTaskCard).join('') : '<div class="bd-empty">مفيش مهام لسه في المشروع ده</div>';
  document.getElementById('bd-project-tasks-list').querySelectorAll('[data-bd-action]').forEach(()=>{});
  // reuse the generic handlers by scanning the whole modal
  const modalContent = document.getElementById('bd-project-tasks-list');
  modalContent.querySelectorAll('[data-bd-action="toggle-task"]').forEach(x=>x.addEventListener('click',()=>{bdToggleTask(x.dataset.id);bdRenderProjectTasksModal();}));
  modalContent.querySelectorAll('[data-bd-action="cycle-stage"]').forEach(x=>x.addEventListener('click',(ev)=>{ev.stopPropagation();bdCycleStage(x.dataset.id);bdRenderProjectTasksModal();}));
  modalContent.querySelectorAll('[data-bd-action="delete-task"]').forEach(x=>x.addEventListener('click',()=>{bdDeleteTask(x.dataset.id);bdRenderProjectTasksModal();}));
  modalContent.querySelectorAll('[data-bd-action="edit-task"]').forEach(x=>x.addEventListener('click',()=>{
    const t=(state.boardTasks||[]).find(y=>y.id===x.dataset.id); if(t) bdOpenTaskModal({editTask:t});
  }));
}


/* ===== BD_TYPE_META ===== */
const BD_TYPE_META = [
  {key:'meeting',label:'🗓️ اجتماع'},
  {key:'call',label:'📞 مكالمة'},
  {key:'errand',label:'🚗 مشوار'},
  {key:'site_visit',label:'🏗️ زيارة موقع'},
  {key:'office_work',label:'💻 شغل مكتب'},
  {key:'design',label:'✏️ رسومات/تصميم'},
  {key:'none',label:'📋 بدون نوع'}
];


/* ===== BD_STAGE_LABEL ===== */
const BD_STAGE_LABEL = {not_started:'لسه ما بدأش',in_progress:'شغال عليها',blocked:'واقفة',done:'خلصت'};
