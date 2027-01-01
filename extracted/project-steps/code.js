/* ===== openStepsTemplate ===== */
function openStepsTemplate(){
  stepsCtx = { kind:'template' }; stepsEditMode = true;
  renderProjectSteps();
  document.getElementById('overlay-project-steps').classList.add('show');
}


/* ===== renderPmHub ===== */
function renderPmHub(){
  const el = document.getElementById('pm-projects'); if(!el) return;
  const list = v2Projects();
  el.innerHTML = list.length ? list.map(p=>{
    const sp = stepsProgress(p);
    return `<div class="pm-proj" onclick="openProjectSteps('${p.id}')">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;">
        <b>${escapeHtml(p.name)}</b><span class="pm-pct">${sp.total ? sp.pct + '%' : 'لسه مفيش خطوات'}</span></div>
      ${sp.total ? `<div class="step-bar"><span style="width:${sp.pct}%"></span></div>
      <div class="hint">${sp.doing.length ? '🔨 ' + escapeHtml(sp.doing.map(s=>s.title).join('، ')) : (sp.next.length ? '🟢 الجاية: ' + escapeHtml(sp.next[0].title) : '')}</div>` : '<div class="hint">دوس عشان تبدأ خطوات المشروع من القالب</div>'}
      ${sp.warnings.map(w=>`<div class="step-warn">${escapeHtml(w)}</div>`).join('')}
    </div>`;
  }).join('') : '<div class="no-hist">مفيش مشاريع شغالة</div>';
}


/* ===== openProjectSteps ===== */
async function openProjectSteps(projectId){
  const id = projectId || activeProjectDashboardId;
  const p = (state.projects||[]).find(x=>x.id===id); if(!p) return;
  stepsCtx = { kind:'project', id }; stepsEditMode = false;
  if(!p.steps || !p.steps.length){ p.steps = stepsCloneTemplate(); await saveState(); }
  renderProjectSteps();
  document.getElementById('overlay-project-steps').classList.add('show');
}


/* ===== renderHomeSteps ===== */
function renderHomeSteps(){
  const el = document.getElementById('home-steps-wrap'); if(!el) return;
  const items = v2Projects().map(p=>({ p, sp: stepsProgress(p) })).filter(x=> x.sp.total);
  if(!items.length){ el.innerHTML = ''; return; }
  el.innerHTML = `<div class="card" style="padding:14px 16px;margin-bottom:16px;border:2px dashed var(--gold);">
    <div style="font-weight:900;font-size:15px;margin-bottom:8px;">🆕 🪜 المشاريع وصلت لفين</div>
    ${items.map(({p,sp})=>`<div class="pm-proj" onclick="openProjectSteps('${p.id}')" style="margin-bottom:8px;">
      <div style="display:flex;justify-content:space-between;"><b>${escapeHtml(p.name)}</b><span class="pm-pct">${sp.pct}%</span></div>
      <div class="step-bar"><span style="width:${sp.pct}%"></span></div>
      <div class="hint">${sp.doing.length ? '🔨 ' + escapeHtml(sp.doing.map(s=>s.title).join('، ')) : ''}${sp.next.length ? (sp.doing.length ? ' · ' : '') + '🟢 الجاية: ' + escapeHtml(sp.next[0].title) : ''}</div>
      ${sp.warnings.map(w=>`<div class="step-warn">${escapeHtml(w)}</div>`).join('')}
    </div>`).join('')}
  </div>`;
}


/* ===== stepsCloneTemplate ===== */
function stepsCloneTemplate(){
  const map = {};
  state.stepTemplate.forEach(t=>{ map[t.id] = uid(); });
  return state.stepTemplate.map(t=>({ id: map[t.id], title: t.title, phase: t.phase, after: (t.after||[]).map(a=>map[a]).filter(Boolean), status:'todo' }));
}


/* ===== toggleStepsEditMode ===== */
function toggleStepsEditMode(){ stepsEditMode = !stepsEditMode; renderProjectSteps(); }


/* ===== resetStepsFromTemplate ===== */
async function resetStepsFromTemplate(){
  const p = stepsProject(); if(!p) return;
  if(!(await v2Confirm('هترجّع خطوات المشروع ده زي القالب، واللي اتعلّم عليه هيتمسح. متأكد؟', 'أيوه', 'لا'))) return;
  p.steps = stepsCloneTemplate(); p.progress = 0;
  renderProjectSteps(); await saveState();
}


/* ===== V2_PHASES ===== */
const V2_PHASES = ['البداية','التأسيس','التشطيب الخشن','التشطيب','التسليم'];


/* ===== stepsCtx ===== */
let stepsCtx = null;

/* ===== stepsEditMode ===== */
let stepsEditMode = false;


/* ===== editingStepId ===== */
let editingStepId = null;


/* ===== stepsList ===== */
function stepsList(){
  if(!stepsCtx) return [];
  if(stepsCtx.kind==='template') return state.stepTemplate;
  const p = (state.projects||[]).find(x=>x.id===stepsCtx.id);
  return p ? (p.steps = p.steps || []) : [];
}


/* ===== stepsProject ===== */
function stepsProject(){ return stepsCtx && stepsCtx.kind==='project' ? (state.projects||[]).find(x=>x.id===stepsCtx.id) : null; }


/* ===== renderProjectSteps ===== */
function renderProjectSteps(){
  const steps = stepsList(), p = stepsProject(), tpl = stepsCtx.kind==='template';
  document.getElementById('ps-title').textContent = tpl ? '🪜 قالب الخطوات (لكل المشاريع الجديدة)' : '🪜 خطوات المشروع';
  document.getElementById('ps-sub').textContent = tpl ? 'ده الترتيب اللي أي مشروع جديد بيبدأ بيه. "مينفعش تبدأ غير لما…" هي اللي بتخلي البرنامج ينبهك.' : (p ? p.name + ' — اضغط على الدايرة: لسه ← شغالين ← خلصت' : '');
  document.getElementById('ps-reset-btn').style.display = tpl ? 'none' : '';
  document.getElementById('ps-edit-toggle').style.display = tpl ? 'none' : '';
  document.getElementById('ps-edit-toggle').textContent = stepsEditMode ? '✓ خلصت تعديل' : '✏️ ترتيب وتعديل';
  if(!tpl && p){
    const sp = stepsProgress(p);
    document.getElementById('ps-summary').innerHTML = `<div class="ps-sum">
      <div style="display:flex;justify-content:space-between;align-items:baseline;"><b style="font-size:24px;">${sp.pct}%</b><span class="hint">${sp.done.length} من ${sp.total} خطوة خلصت</span></div>
      <div class="step-bar"><span style="width:${sp.pct}%"></span></div>
      ${sp.doing.length ? `<div class="hint" style="margin-top:6px;">🔨 شغالين في: <b>${escapeHtml(sp.doing.map(s=>s.title).join('، '))}</b></div>` : ''}
      ${sp.next.length ? `<div class="hint">🟢 تقدر تبدأ: ${escapeHtml(sp.next.slice(0,4).map(s=>s.title).join('، '))}</div>` : ''}
      ${sp.warnings.map(w=>`<div class="step-warn">${escapeHtml(w)}</div>`).join('')}
    </div>`;
  } else document.getElementById('ps-summary').innerHTML = '';
  let lastPhase = null;
  document.getElementById('ps-list').innerHTML = steps.map((s,i)=>{
    const b = tpl ? [] : stepBlockers(steps, s);
    const head = s.phase!==lastPhase ? `<div class="step-phase">${escapeHtml(s.phase||'—')}</div>` : '';
    lastPhase = s.phase;
    const afterNames = (s.after||[]).map(id=>{ const x = steps.find(y=>y.id===id); return x ? x.title : null; }).filter(Boolean);
    let sub = '';
    if(tpl) sub = afterNames.length ? '↳ بعد: ' + afterNames.join('، ') : 'أول خطوة';
    else if(s.status==='done') sub = `✅ خلصت ${v2FmtDay(s.doneAt)}${s.doneBy ? ' · ' + s.doneBy : ''}`;
    else if(s.status==='doing') sub = `🔨 شغالين فيها${s.startedAt ? ' من ' + v2FmtDay(s.startedAt) : ''}${b.length ? ' — ⚠️ قبل ما ' + b.map(x=>x.title).join('، ') + ' تخلص' : ''}`;
    else sub = b.length ? '🔒 مستنية: ' + b.map(x=>x.title).join('، ') : '🟢 جاهزة تبدأ';
    const circle = tpl ? `<span class="step-num">${i+1}</span>` :
      `<button type="button" class="step-dot ${s.status}" onclick="cycleStep('${s.id}')">${s.status==='done'?'✓':s.status==='doing'?'●':''}</button>`;
    const tools = stepsEditMode ? `<div class="step-tools">
      <button type="button" onclick="moveStep('${s.id}',-1)">↑</button><button type="button" onclick="moveStep('${s.id}',1)">↓</button>
      <button type="button" onclick="openStepEditor('${s.id}')">✏️</button></div>` : '';
    return `${head}<div class="step-row ${tpl?'':s.status} ${!tpl && s.status==='todo' && b.length ? 'blocked' : ''}">
      ${circle}<div style="flex:1;min-width:0;"><div class="step-t">${escapeHtml(s.title)}</div><div class="step-s">${escapeHtml(sub)}</div></div>${tools}</div>`;
  }).join('') || '<div class="no-hist">مفيش خطوات — دوس "+ خطوة"</div>';
}


/* ===== cycleStep ===== */
async function cycleStep(id){
  const steps = stepsList(), s = steps.find(x=>x.id===id), p = stepsProject(); if(!s || !p) return;
  const order = { todo:'doing', doing:'done', done:'todo' };
  const to = order[s.status||'todo'];
  if(to!=='todo'){
    const b = stepBlockers(steps, s);
    if(b.length){
      const ok = await v2Confirm(`⚠️ استنى!\n"${s.title}" المفروض متبدأش غير لما دول يخلصوا:\n\n${b.map(x=>'• '+x.title).join('\n')}\n\nتكمل برضه؟`, 'أيوه، كمّل', 'لا، استنى');
      if(!ok) return;
    }
  } else if(!(await v2Confirm(`ترجّع "${s.title}" لـ "لسه"؟`, 'أيوه', 'لا'))) return;
  const me = getDeviceUser();
  s.status = to;
  if(to==='doing'){ s.startedAt = s.startedAt || new Date().toISOString(); }
  if(to==='done'){ s.doneAt = new Date().toISOString(); s.doneBy = me || ''; }
  if(to==='todo'){ delete s.doneAt; delete s.doneBy; delete s.startedAt; }
  const pct = stepsProgress(p).pct; p.progress = pct;
  renderProjectSteps();
  await saveState();
  if(to==='done'){
    const unlocked = steps.filter(x=> x.status==='todo' && (x.after||[]).includes(s.id) && !stepBlockers(steps, x).length);
    showToast(unlocked.length ? `✅ تمام — كده تقدر تبدأ: ${unlocked.map(x=>x.title).join('، ')}` : `✅ "${s.title}" خلصت`);
    feedPush(`✅ خلّص "${s.title}" في ${p.name}`);
  } else if(to==='doing') feedPush(`🔨 بدأ "${s.title}" في ${p.name}`);
}


/* ===== moveStep ===== */
async function moveStep(id, dir){
  const steps = stepsList(), i = steps.findIndex(x=>x.id===id), j = i + dir;
  if(i<0 || j<0 || j>=steps.length) return;
  [steps[i], steps[j]] = [steps[j], steps[i]];
  // crossing into another phase: the moved step joins the phase of the one it passed
  if(steps[j].phase!==steps[i].phase) steps[j].phase = steps[i].phase;
  renderProjectSteps(); await saveState();
}


/* ===== stepDescendants ===== */
function stepDescendants(steps, id){
  const out = new Set([id]); let grew = true;
  while(grew){ grew = false; steps.forEach(s=>{ if(!out.has(s.id) && (s.after||[]).some(a=>out.has(a))){ out.add(s.id); grew = true; } }); }
  return out;
}


/* ===== openStepEditor ===== */
function openStepEditor(id){
  const steps = stepsList(); editingStepId = id;
  const s = id ? steps.find(x=>x.id===id) : null;
  document.getElementById('se-title').textContent = s ? 'تعديل خطوة' : 'خطوة جديدة';
  document.getElementById('seName').value = s ? s.title : '';
  document.getElementById('sePhase').value = s ? (s.phase||'') : (steps.length ? steps[steps.length-1].phase : V2_PHASES[0]);
  document.getElementById('sePhaseList').innerHTML = [...new Set([...V2_PHASES, ...steps.map(x=>x.phase).filter(Boolean)])].map(x=>`<option value="${escapeHtml(x)}">`).join('');
  const blocked = id ? stepDescendants(steps, id) : new Set();
  document.getElementById('seAfter').innerHTML = steps.filter(x=> !blocked.has(x.id)).map(x=>
    `<label class="checkbox-label"><input type="checkbox" value="${x.id}" ${s && (s.after||[]).includes(x.id) ? 'checked' : ''}> ${escapeHtml(x.title)}</label>`).join('') || '<div class="hint">مفيش خطوات قبلها</div>';
  document.getElementById('seDelete').style.display = s ? '' : 'none';
  document.getElementById('overlay-step-edit').classList.add('show');
}


/* ===== saveStep ===== */
async function saveStep(){
  const steps = stepsList();
  const title = document.getElementById('seName').value.trim();
  if(!title){ showToast('اكتب اسم الخطوة'); return; }
  const phase = document.getElementById('sePhase').value.trim();
  const after = [...document.querySelectorAll('#seAfter input:checked')].map(x=>x.value);
  if(editingStepId){
    Object.assign(steps.find(x=>x.id===editingStepId), { title, phase, after });
  } else {
    const s = { id: uid(), title, phase, after, status:'todo' };
    if(stepsCtx.kind==='template') delete s.status;
    // goes after the last step of its phase
    let at = -1; steps.forEach((x,i)=>{ if(x.phase===phase) at = i; });
    steps.splice(at>=0 ? at+1 : steps.length, 0, s);
  }
  closeModal('overlay-step-edit'); renderProjectSteps(); await saveState();
}


/* ===== deleteStep ===== */
async function deleteStep(){
  const steps = stepsList(), s = steps.find(x=>x.id===editingStepId); if(!s) return;
  if(!(await v2Confirm(`تمسح "${s.title}"؟`, 'امسح', 'لا'))) return;
  steps.splice(steps.indexOf(s), 1);
  steps.forEach(x=>{ x.after = (x.after||[]).filter(a=>a!==s.id); });
  closeModal('overlay-step-edit'); renderProjectSteps(); await saveState();
}
