/* ===== ctxHide ===== */
function ctxHide(id){ const o = document.getElementById(id); if(o) o.classList.toggle('show', false); }


/* ===== txShowCode ===== */
function txShowCode(){
  const last = txJustCoded.pop(); txJustCoded = [];
  if(!last) return;
  let el = document.getElementById('tx-code-bar');
  if(!el){ el = document.createElement('div'); el.id = 'tx-code-bar'; document.body.appendChild(el); }
  el.innerHTML = `<div><small>${last.kind==='income' ? 'كود الدفعة' : 'كود الفاتورة'} — اكتبه بالقلم على الورقة</small><b dir="ltr">${last.code}</b></div>
    <button type="button" onclick="navigator.clipboard && navigator.clipboard.writeText('${last.code}').then(()=>showToast('اتنسخ'),()=>{})">نسخ</button><button type="button" onclick="this.parentElement.hidden=true">✕</button>`;
  el.className = 'show';
}


/* ===== testMorningNotice ===== */
function testMorningNotice(){
  syncNativeInfo();
  if(window.IbtkarNative && IbtkarNative.testMorning){ IbtkarNative.testMorning(); showToast('بص على الإشعارات فوق'); return; }
  showMorningInPage(true);
}


/* ===== pickProjectInto ===== */
function pickProjectInto(selId, inputId){
  const sel = document.getElementById(selId);
  const input = document.getElementById(inputId);
  if(!sel || !input || !sel.value || input.readOnly) return;
  input.value = sel.value;
  input.dispatchEvent(new Event('input'));
  sel.value = '';
}


/* ===== ACTORS ===== */
const ACTORS = ['بسنت','إسلام'];


/* ===== syncGuardKept ===== */
let syncGuardKept = 0;


/* ===== dismissPaymentReminder ===== */
async function dismissPaymentReminder(id){
  const r = (state.paymentReminders||[]).find(x=>x.id===id);
  if(!r) return;
  r.dismissed = true;
  try{ renderHome(); }catch(e){}
  await saveState();
}


/* ===== getBoardTasksForDate ===== */
function getBoardTasksForDate(dateStr){
  return (state.boardTasks||[]).filter(t=>!t.done && t.dueDate===dateStr);
}


/* ===== getSupplierVisitsForDate ===== */
function getSupplierVisitsForDate(dateStr){
  const results = [];
  (state.suppliers||[]).forEach(s=>{
    (s.jobOrders||[]).forEach(j=>{
      if(j.date === dateStr) results.push({ supplier: s, job: j });
    });
  });
  return results;
}


/* ===== populateProjectLinkSelect ===== */
function populateProjectLinkSelect(){
  const sel = document.getElementById('qeProjectLink');
  const projects = state.projects || [];
  sel.innerHTML = '<option value="">-- من غير ربط --</option>' +
    projects.map(p=>`<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('');
  sel.value = pricingDraft.projectId || '';
}


/* ===== IDEA_CATEGORIES_DEFAULT ===== */
const IDEA_CATEGORIES_DEFAULT = ['دهانات','سيراميك','إضاءة','أثاث','مطابخ','حمامات','واجهات خارجية','لاندسكيب','أخرى'];


/* ===== V2_KITCHEN_PRICES ===== */
const V2_KITCHEN_PRICES = {
  materials: {
    'MDF لاكيه': { lower: 9000, upper: 7000, tall: 18000 },
    'HPL': { lower: 7000, upper: 5500, tall: 14000 },
    'أكريليك': { lower: 11000, upper: 8500, tall: 22000 },
    'خشب طبيعي': { lower: 16000, upper: 12000, tall: 30000 }
  },
  worktops: { 'جرانيت': 3500, 'رخام': 4500, 'كوارتز': 9000, 'كوريان': 8000 },
  sink: 6000, install: 5000, profit: 20
};


/* ===== v2Clone ===== */
function v2Clone(x){ return JSON.parse(JSON.stringify(x)); }
