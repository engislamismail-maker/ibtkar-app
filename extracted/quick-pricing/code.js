/* ===== shareEstimatePDF ===== */
async function shareEstimatePDF(){
  if(!pricingDraft || !pricingDraft.name || !pricingDraft.name.trim()){ showToast('اكتب اسم التسعير الأول'); return; }
  showToast('جاري تجهيز الملف للمشاركة...');
  try{
    const blob = await buildEstimatePDFBlob();
    if(!blob) return;
    const filename = estimatePDFFilename();
    const file = new File([blob], filename, { type: 'application/pdf' });
    if(navigator.canShare && navigator.canShare({ files: [file] })){
      try{
        await navigator.share({ files: [file], title: 'تسعير سريع', text: `تسعير سريع — ${pricingDraft.name}` });
        return;
      }catch(shareErr){
        if(shareErr && shareErr.name === 'AbortError') return;
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(()=> URL.revokeObjectURL(url), 4000);
    showToast('المتصفح ده مش بيدعم مشاركة الملفات مباشرة — اتحمل الملف بدل كده، ارفعه يدوي على واتساب');
  }catch(e){
    showToast('حصلت مشكلة في المشاركة');
  }
}


/* ===== downloadEstimatePDF ===== */
async function downloadEstimatePDF(){
  if(!pricingDraft || !pricingDraft.name || !pricingDraft.name.trim()){ showToast('اكتب اسم التسعير الأول'); return; }
  showToast('جاري تجهيز الـ PDF...');
  try{
    const blob = await buildEstimatePDFBlob();
    if(!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = estimatePDFFilename();
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(()=> URL.revokeObjectURL(url), 4000);
    showToast('اتحمل الـ PDF');
  }catch(e){
    showToast('حصلت مشكلة في إنشاء الـ PDF');
  }
}


/* ===== openMaterialPrices ===== */
function openMaterialPrices(){
  renderMaterialPricesTable();
  document.getElementById('overlay-material-prices').classList.add('show');
}


/* ===== deleteEstimateConfirm ===== */
async function deleteEstimateConfirm(){
  if(!editingEstimateId) return;
  const est = (state.quickEstimates || []).find(e=>e.id===editingEstimateId);
  if(!est) return;
  if(!(await confirmDelete(`متأكد إنك عايز تحذف تسعير "${est.name}"؟`))) return;
  state.quickEstimates = state.quickEstimates.filter(e=>e.id!==editingEstimateId);
  closeModal('overlay-pricing-editor');
  renderEstimatesList();
  await saveState();
  showToast('تم حذف التسعير');
}


/* ===== saveEstimate ===== */
async function saveEstimate(){
  if(!pricingDraft.name || !pricingDraft.name.trim()){ showToast('اكتب اسم التسعير الأول'); return; }
  state.quickEstimates = state.quickEstimates || [];
  state.quickEstimates.forEach(e=>{ e.rooms = e.rooms || []; });
  if(editingEstimateId){
    const idx = state.quickEstimates.findIndex(e=>e.id===editingEstimateId);
    pricingDraft.id = editingEstimateId;
    pricingDraft.updatedAt = new Date().toISOString();
    if(idx > -1) state.quickEstimates[idx] = pricingDraft;
    else state.quickEstimates.push(pricingDraft);
  }else{
    pricingDraft.id = uid();
    pricingDraft.createdAt = new Date().toISOString();
    state.quickEstimates.push(pricingDraft);
    editingEstimateId = pricingDraft.id;
  }
  closeModal('overlay-pricing-editor');
  renderEstimatesList();
  await saveState();
  showToast('تم حفظ التسعير');
}


/* ===== addEstimateRoom ===== */
function addEstimateRoom(){
  pricingDraft.rooms.push({ id: uid(), name: '', l: 0, w: 0, h: 2.8, waste: 10 });
  renderPricingEditor();
}


/* ===== openCatalogEditor ===== */
function openCatalogEditor(){
  renderCatalogEditor();
  document.getElementById('overlay-catalog-editor').classList.add('show');
}


/* ===== estimatePDFFilename ===== */
function estimatePDFFilename(){
  const safeName = (pricingDraft.name || 'تسعير').replace(/\s+/g, '-');
  const dateStr = new Date().toISOString().slice(0,10);
  return `تسعير-سريع-${safeName}-${dateStr}.pdf`;
}


/* ===== buildEstimatePDFBlob ===== */
async function buildEstimatePDFBlob(){
  if(!pricingDraft) return null;
  if(!window.html2canvas || !window.jspdf){
    showToast('مكتبة الـ PDF لسه بتحمّل، جرب تاني بعد شوية');
    return null;
  }
  const result = computeEstimateResult(pricingDraft);
  const brandLogo = document.querySelector('.brand-mark');
  const printLogo = document.getElementById('qe-print-logo');
  if(brandLogo) printLogo.src = brandLogo.src;
  document.getElementById('qe-print-body').innerHTML = buildEstimatePDFBodyHTML(pricingDraft, result);

  const wrap = document.getElementById('qe-print-wrap');
  wrap.style.display = 'block';
  await new Promise(r=>setTimeout(r, 60));

  let blob = null;
  try{
    const canvas = await html2canvas(document.getElementById('qe-print-card'), {
      scale: 2, useCORS: true, backgroundColor: '#ffffff'
    });
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const imgWidth = pageWidth;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;
    const imgData = canvas.toDataURL('image/png');

    let heightLeft = imgHeight;
    let position = 0;
    pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
    heightLeft -= pageHeight;
    while(heightLeft > 0){
      position = heightLeft - imgHeight;
      pdf.addPage();
      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;
    }
    blob = pdf.output('blob');
  }finally{
    wrap.style.display = 'none';
  }
  return blob;
}


/* ===== renderMaterialPricesTable ===== */
function renderMaterialPricesTable(){
  const el = document.getElementById('material-prices-table');
  let currentSection = null;
  let html = '<table class="qe-table"><thead><tr><th>البند</th><th>الوحدة</th><th>سعر الوحدة</th><th>ملاحظات</th></tr></thead><tbody>';
  getEffectiveCatalog().forEach(item=>{
    if(item.section !== currentSection){
      currentSection = item.section;
      html += `<tr class="qe-section-row"><td colspan="4">${escapeHtml(item.section)}</td></tr>`;
    }
    const price = (state.materialPrices && state.materialPrices[item.id] != null) ? state.materialPrices[item.id] : item.defaultPrice;
    html += `<tr>
      <td>${escapeHtml(item.name)}</td>
      <td>${escapeHtml(item.unit)}</td>
      <td><input type="number" id="mp-${item.id}" value="${price}" min="0" step="1"></td>
      <td style="font-size:11.5px;color:var(--muted);">${escapeHtml(item.note || '')}</td>
    </tr>`;
  });
  html += '</tbody></table>';
  el.innerHTML = html;
}


/* ===== buildEstimatePDFBodyHTML ===== */
function buildEstimatePDFBodyHTML(draft, result){
  const projName = draft.projectId ? (((state.projects||[]).find(p=>p.id===draft.projectId))||{}).name : null;

  const infoRow = (label, val) => `<div style="display:inline-block;margin-inline-end:28px;margin-bottom:14px;">
    <div style="font-size:11px;color:#8C8177;">${label}</div>
    <div style="font-size:14px;font-weight:900;">${escapeHtml(val || '—')}</div>
  </div>`;
  const sectionTitle = (t) => `<div style="font-size:14px;font-weight:900;margin:22px 0 8px;padding-top:14px;border-top:1px solid #E6DED2;">${t}</div>`;
  const table = (headers, rows) => {
    if(rows.length===0) return `<div style="font-size:12.5px;color:#8C8177;">لا توجد بيانات</div>`;
    const th = headers.map(h=>`<th style="text-align:start;padding:6px 8px;font-size:11px;color:#8C8177;border-bottom:1.5px solid #E6DED2;">${h}</th>`).join('');
    const trs = rows.map(r=> `<tr>${r.map(c=>`<td style="padding:6px 8px;font-size:12.5px;border-bottom:1px solid #F0EBE3;">${c}</td>`).join('')}</tr>`).join('');
    return `<table style="width:100%;border-collapse:collapse;"><thead><tr>${th}</tr></thead><tbody>${trs}</tbody></table>`;
  };

  const roomRows = (draft.rooms || []).map(r=>{
    const floor = (r.l||0) * (r.w||0);
    const wall = 2 * ((r.l||0) + (r.w||0)) * (r.h||0);
    const floorWaste = floor * (1 + ((r.waste||0)/100));
    return [escapeHtml(r.name || '—'), r.l, r.w, r.h, floor.toFixed(2), wall.toFixed(2), floorWaste.toFixed(2)];
  });

  const boqRows = result.boqRows.map(({item, qty, price, lineTotal})=>[
    escapeHtml(item.section), escapeHtml(item.name), escapeHtml(item.unit), qty.toFixed(2), fmtMoney(price), fmtMoney(lineTotal)
  ]);

  const sectionRows = Object.keys(result.sectionTotals).map(s=>[escapeHtml(s), fmtMoney(result.sectionTotals[s])]);

  return `
    <div style="margin-bottom:8px;">
      ${infoRow('اسم التسعير', draft.name)}
      ${projName ? infoRow('المشروع', projName) : ''}
      ${infoRow('تاريخ التقرير', fmtDateTime(new Date().toISOString()))}
    </div>

    ${sectionTitle('📐 حاسبة الكميات')}
    ${table(['الغرفة','الطول','العرض','الارتفاع','أرضية م٢','حوائط م٢','أرضية+هالك'], roomRows)}

    ${sectionTitle('🧾 المقايسة')}
    ${table(['القسم','البند','الوحدة','الكمية','سعر الوحدة','الإجمالي'], boqRows)}

    ${sectionTitle('الملخص حسب القسم')}
    ${table(['القسم','الإجمالي'], sectionRows)}

    <div style="margin-top:16px;background:#F5F1EC;border-radius:12px;padding:16px;">
      <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px;"><span>إجمالي البنود</span><b>${fmtMoney(result.subtotal)}</b></div>
      <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px;"><span>احتياطي طوارئ (${result.contingencyPercent}%)</span><b>${fmtMoney(result.contingencyAmt)}</b></div>
      <div style="display:flex;justify-content:space-between;font-size:17px;font-weight:900;border-top:1.5px solid #E6DED2;padding-top:8px;margin-top:6px;"><span>التكلفة الإجمالية المتوقعة</span><b>${fmtMoney(result.grandTotal)}</b></div>
    </div>

    <div style="margin-top:26px;padding-top:12px;border-top:1px solid #E6DED2;font-size:11px;color:#8C8177;">
      تم الإصدار بواسطة IBTKAR Architecture Development — ${fmtDateTime(new Date().toISOString())}
    </div>
  `;
}


/* ===== buildRateLibrary ===== */
function buildRateLibrary(){
  const groups = {};
  (state.expenses||[]).filter(e=> Number(e.qty)>0 && Number(e.amount)>0).forEach(e=>{
    const key = (e.rateItem || e.description || 'بند') + '|' + (e.unit || '');
    (groups[key] = groups[key] || { item: e.rateItem || e.description || 'بند', unit: e.unit || '', rows: [] }).rows.push({ rate: e.amount / e.qty, date: e.date, project: e.project });
  });
  return Object.values(groups).map(g=>{
    g.rows.sort((a,b)=> new Date(b.date) - new Date(a.date));
    const r = g.rows.map(x=>x.rate);
    return { ...g, last: g.rows[0], avg: r.reduce((a,b)=>a+b,0)/r.length, min: Math.min(...r), max: Math.max(...r) };
  }).sort((a,b)=> new Date(b.last.date) - new Date(a.last.date));
}


/* ===== renderRateLibrary ===== */
function renderRateLibrary(){
  const el = document.getElementById('rate-library'); if(!el) return;
  const lib = buildRateLibrary();
  const r2 = n=> fmtMoney(Math.round(n));
  el.innerHTML = `<div class="card" style="padding:14px 16px;margin-bottom:16px;border:2px dashed var(--gold);">
    <div style="font-weight:900;font-size:16px;margin-bottom:4px;">🆕 📚 أسعاركم الفعلية</div>
    <div class="hint" style="margin-bottom:8px;">من المصروفات اللي اتكتب فيها كمية — آخر سعر دفعتوه، والمتوسط، ومن أنهي مشروع.</div>
    ${lib.length ? `<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:13.5px;min-width:480px;">
      <tr style="color:var(--muted);font-size:12px;"><th style="text-align:right;padding:6px;">البند</th><th style="text-align:right;">آخر سعر</th><th style="text-align:right;">المتوسط</th><th style="text-align:right;">من … لـ</th><th style="text-align:right;">مرات</th></tr>
      ${lib.map(g=>`<tr style="border-top:1px solid var(--border);"><td style="padding:7px 6px;"><b>${escapeHtml(g.item)}</b> / ${escapeHtml(g.unit)}</td><td>${r2(g.last.rate)} <span class="hint">(${escapeHtml(g.last.project||'')})</span></td><td>${r2(g.avg)}</td><td>${r2(g.min)} – ${r2(g.max)}</td><td>${g.rows.length}</td></tr>`).join('')}
    </table></div>
    <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
      <select id="rlItem" style="flex:2;min-width:150px;" onchange="renderRateCalc()">${lib.map((g,i)=>`<option value="${i}">${escapeHtml(g.item)} / ${escapeHtml(g.unit)}</option>`).join('')}</select>
      <input type="number" id="rlQty" placeholder="الكمية" style="flex:1;min-width:80px;" oninput="renderRateCalc()">
    </div>
    <div id="rlOut" class="hint" style="margin-top:6px;"></div>`
    : '<div class="no-hist">لسه مفيش — أول ما تسجل مصروف وتكتب الكمية (مثلاً ٤٠ م²) هيظهر هنا سعر الوحدة.</div>'}
  </div>`;
}


/* ===== renderRateCalc ===== */
function renderRateCalc(){
  const lib = buildRateLibrary(), g = lib[document.getElementById('rlItem').value], q = parseFloat(document.getElementById('rlQty').value);
  const admin = (state.settings && state.settings.defaultAdminPercent) || 15;
  document.getElementById('rlOut').innerHTML = (g && q>0) ? `بآخر سعر: <b>${fmtMoney(Math.round(g.last.rate*q))}</b> · بالمتوسط: ${fmtMoney(Math.round(g.avg*q))} · للعميل (+${admin}٪ إدارة): <b>${fmtMoney(Math.round(g.last.rate*q*(1+admin/100)))}</b>` : '';
}


/* ===== renderEstimatesList ===== */
{ const _rel = renderEstimatesList; renderEstimatesList = function(){ _rel(); try{ renderRateLibrary(); }catch(e){ console.error(e); } }; }


/* ===== editingEstimateId ===== */
let editingEstimateId = null;

/* ===== renderEstimatesList ===== */
function renderEstimatesList(){
  const content = document.getElementById('estimates-content');
  if(!content) return;
  const q = (document.getElementById('estimateSearchInput').value || '').trim().toLowerCase();
  let list = (state.quickEstimates || []).filter(e=>{
    if(!q) return true;
    const projName = e.projectId ? (((state.projects||[]).find(p=>p.id===e.projectId))||{}).name || '' : '';
    return (e.name||'').toLowerCase().includes(q) || projName.toLowerCase().includes(q);
  });
  list = list.slice().sort((a,b)=> new Date(b.createdAt||0) - new Date(a.createdAt||0));

  renderPricingStats();

  if(list.length===0){
    content.innerHTML = `<div class="empty">
      <h3>${(state.quickEstimates||[]).length===0 ? 'لسه مفيش تسعيرات' : 'مفيش نتائج'}</h3>
      <p>${(state.quickEstimates||[]).length===0 ? 'دوس "+ تسعير جديد" وابدأ من مقاسات الغرف' : 'جرب تغيّر البحث'}</p>
      ${(state.quickEstimates||[]).length===0 ? '<button class="btn btn-primary" style="margin-top:12px" onclick="openAddEstimate()">+ تسعير جديد</button>' : ''}
    </div>`;
    return;
  }

  content.innerHTML = list.map(e=>{
    const result = computeEstimateResult(e);
    const projName = e.projectId ? (((state.projects||[]).find(p=>p.id===e.projectId))||{}).name : null;
    const dateLabel = e.createdAt ? new Date(e.createdAt).toLocaleDateString('ar-EG', {day:'numeric', month:'short', year:'numeric', numberingSystem:'latn'}) : '';
    return `<div class="qe-card" onclick="openEstimate('${e.id}')">
      <div class="qe-card-top">
        <div class="qe-card-title">${escapeHtml(e.name)}</div>
        <div class="qe-card-total">${fmtMoney(result.grandTotal)}</div>
      </div>
      <div class="qe-card-meta">${projName ? '🏗️ ' + escapeHtml(projName) + ' · ' : ''}${(e.rooms||[]).length} غرفة${dateLabel ? ' · ' + dateLabel : ''}</div>
    </div>`;
  }).join('');
}


/* ===== renderPricingStats ===== */
function renderPricingStats(){
  const el = document.getElementById('pricing-stats');
  if(!el) return;
  const list = state.quickEstimates || [];
  const totalValue = list.reduce((s,e)=> s + computeEstimateResult(e).grandTotal, 0);
  el.innerHTML = `
    <div class="stat"><b>${list.length}</b><span>عدد التسعيرات</span></div>
    <div class="stat"><b>${fmtMoney(totalValue)}</b><span>إجمالي كل التسعيرات</span></div>
  `;
}


/* ===== openAddEstimate ===== */
function openAddEstimate(){
  editingEstimateId = null;
  pricingDraft = { id: null, name: '', projectId: '', rooms: [], manualQty: {}, contingencyPercent: 10 };
  document.getElementById('qe-title').textContent = 'تسعير جديد';
  document.getElementById('qe-delete-wrap').style.display = 'none';
  document.getElementById('qeName').value = '';
  document.getElementById('qeContingency').value = '10';
  populateLocationDatalist();
  populateProjectLinkSelect();
  renderPricingEditor();
  document.getElementById('overlay-pricing-editor').classList.add('show');
}


/* ===== openEstimate ===== */
function openEstimate(id){
  const est = (state.quickEstimates || []).find(e=>e.id===id);
  if(!est) return;
  editingEstimateId = id;
  pricingDraft = JSON.parse(JSON.stringify(est)); // deep clone so edits are draft-only until saved
  document.getElementById('qe-title').textContent = 'تعديل التسعير';
  document.getElementById('qe-delete-wrap').style.display = 'block';
  document.getElementById('qeName').value = pricingDraft.name || '';
  document.getElementById('qeContingency').value = pricingDraft.contingencyPercent != null ? pricingDraft.contingencyPercent : 10;
  populateProjectLinkSelect();
  renderPricingEditor();
  document.getElementById('overlay-pricing-editor').classList.add('show');
}


/* ===== removeEstimateRoom ===== */
function removeEstimateRoom(roomId){
  pricingDraft.rooms = pricingDraft.rooms.filter(r=>r.id!==roomId);
  renderPricingEditor();
}


/* ===== updateRoomField ===== */
function updateRoomField(roomId, field, value){
  const room = pricingDraft.rooms.find(r=>r.id===roomId);
  if(!room) return;
  room[field] = field==='name' ? value : (parseFloat(value) || 0);
  renderPricingEditor();
}


/* ===== updateManualQty ===== */
function updateManualQty(itemId, value){
  pricingDraft.manualQty = pricingDraft.manualQty || {};
  pricingDraft.manualQty[itemId] = parseFloat(value) || 0;
  renderPricingEditor();
}


/* ===== renderPricingEditor ===== */
function renderPricingEditor(){
  const activeEl = document.activeElement;
  const activeId = activeEl && activeEl.id;
  const selStart = activeEl && typeof activeEl.selectionStart === 'number' ? activeEl.selectionStart : null;
  const selEnd = activeEl && typeof activeEl.selectionEnd === 'number' ? activeEl.selectionEnd : null;

  pricingDraft.name = document.getElementById('qeName').value;
  pricingDraft.projectId = document.getElementById('qeProjectLink').value;
  pricingDraft.contingencyPercent = parseFloat(document.getElementById('qeContingency').value) || 0;

  const roomRows = pricingDraft.rooms.map(r=>{
    const floor = (r.l||0) * (r.w||0);
    const wall = 2 * ((r.l||0) + (r.w||0)) * (r.h||0);
    const floorWaste = floor * (1 + ((r.waste||0)/100));
    return `<tr>
      <td><input type="text" id="qeRoomName-${r.id}" value="${escapeHtml(r.name)}" placeholder="اسم الغرفة" onchange="updateRoomField('${r.id}','name',this.value)"></td>
      <td><input type="number" id="qeRoomL-${r.id}" value="${r.l}" step="0.1" min="0" oninput="updateRoomField('${r.id}','l',this.value)"></td>
      <td><input type="number" id="qeRoomW-${r.id}" value="${r.w}" step="0.1" min="0" oninput="updateRoomField('${r.id}','w',this.value)"></td>
      <td><input type="number" id="qeRoomH-${r.id}" value="${r.h}" step="0.1" min="0" oninput="updateRoomField('${r.id}','h',this.value)"></td>
      <td><input type="number" id="qeRoomWaste-${r.id}" value="${r.waste}" step="1" min="0" oninput="updateRoomField('${r.id}','waste',this.value)"></td>
      <td>${floor.toFixed(2)}</td>
      <td>${wall.toFixed(2)}</td>
      <td>${floorWaste.toFixed(2)}</td>
      <td><button type="button" class="qe-row-del" onclick="removeEstimateRoom('${r.id}')">✕</button></td>
    </tr>`;
  }).join('');

  const result = computeEstimateResult(pricingDraft);

  document.getElementById('qe-rooms-table').innerHTML = pricingDraft.rooms.length ? `<table class="qe-table">
    <thead><tr><th>الغرفة</th><th>الطول</th><th>العرض</th><th>الارتفاع</th><th>هالك %</th><th>أرضية م٢</th><th>حوائط م٢</th><th>أرضية+هالك</th><th></th></tr></thead>
    <tbody>${roomRows}
    <tr style="font-weight:900;"><td>الإجمالي</td><td></td><td></td><td></td><td></td><td>${result.totalFloor.toFixed(2)}</td><td>${result.totalWall.toFixed(2)}</td><td>${result.totalFloorWaste.toFixed(2)}</td><td></td></tr>
    </tbody></table>` : '<div class="no-hist">لسه مفيش غرف — دوس "+ إضافة غرفة"</div>';

  let currentSection = null;
  let boqHtml = '<table class="qe-table"><thead><tr><th>البند</th><th>الوحدة</th><th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th></tr></thead><tbody>';
  result.boqRows.forEach(({item, qty, price, lineTotal})=>{
    if(item.section !== currentSection){
      currentSection = item.section;
      boqHtml += `<tr class="qe-section-row"><td colspan="5">${escapeHtml(item.section)}</td></tr>`;
    }
    const qtyCell = item.qtyMode==='manual'
      ? `<input type="number" id="qeQty-${item.id}" value="${qty}" min="0" step="1" oninput="updateManualQty('${item.id}', this.value)">`
      : `<input type="number" value="${qty.toFixed(2)}" readonly>`;
    boqHtml += `<tr>
      <td>${escapeHtml(item.name)}</td>
      <td>${escapeHtml(item.unit)}</td>
      <td>${qtyCell}</td>
      <td>${fmtMoney(price)}</td>
      <td>${fmtMoney(lineTotal)}</td>
    </tr>`;
  });
  boqHtml += '</tbody></table>';
  document.getElementById('qe-boq-table').innerHTML = boqHtml;

  const sectionRows = Object.keys(result.sectionTotals).map(s=>
    `<div class="qe-total-row"><span>${escapeHtml(s)}</span><span>${fmtMoney(result.sectionTotals[s])}</span></div>`
  ).join('');
  document.getElementById('qe-totals').innerHTML = `
    ${sectionRows}
    <div class="qe-total-row" style="margin-top:6px;padding-top:6px;border-top:1px solid var(--border);"><span>إجمالي البنود</span><span>${fmtMoney(result.subtotal)}</span></div>
    <div class="qe-total-row"><span>احتياطي طوارئ (${result.contingencyPercent}%)</span><span>${fmtMoney(result.contingencyAmt)}</span></div>
    <div class="qe-total-row qe-grand"><span>التكلفة الإجمالية المتوقعة</span><span>${fmtMoney(result.grandTotal)}</span></div>
  `;

  if(activeId){
    const el = document.getElementById(activeId);
    if(el){
      el.focus();
      if(selStart !== null && el.setSelectionRange){
        try{ el.setSelectionRange(selStart, selEnd); }catch(e){}
      }
    }
  }
}


/* ===== saveMaterialPrices ===== */
async function saveMaterialPrices(){
  state.materialPrices = state.materialPrices || {};
  getEffectiveCatalog().forEach(item=>{
    const input = document.getElementById('mp-' + item.id);
    if(input){
      const val = parseFloat(input.value);
      state.materialPrices[item.id] = isNaN(val) ? item.defaultPrice : val;
    }
  });
  closeModal('overlay-material-prices');
  renderEstimatesList();
  await saveState();
  showToast('اتحفظت الأسعار');
}


/* ===== PRICE_CATALOG_DEFAULT ===== */
const PRICE_CATALOG_DEFAULT = [
  {id:'brick_wall', section:'أعمال أساسية', name:'طوب وبناء حوائط', unit:'م٢', qtyMode:'manual', defaultPrice:320, note:'شامل المونة'},
  {id:'plaster', section:'أعمال أساسية', name:'محارة (خامة + مصنعية)', unit:'م٢', qtyMode:'wall', defaultPrice:180, note:''},
  {id:'floor_base', section:'أعمال أساسية', name:'أرضيات وتخانة', unit:'م٢', qtyMode:'floor', defaultPrice:90, note:''},
  {id:'elec_point', section:'كهرباء', name:'نقطة كهرباء (تأسيس)', unit:'نقطة', qtyMode:'manual', defaultPrice:220, note:'بريزة أو مفتاح'},
  {id:'panel', section:'كهرباء', name:'لوحة توزيع', unit:'عدد', qtyMode:'manual', defaultPrice:3500, note:''},
  {id:'light_unit', section:'كهرباء', name:'وحدة إضاءة', unit:'عدد', qtyMode:'manual', defaultPrice:450, note:'سبوت أو نجفة بسيطة'},
  {id:'plumb_point', section:'سباكة', name:'نقطة سباكة (تأسيس)', unit:'نقطة', qtyMode:'manual', defaultPrice:450, note:'ماسورة صرف وتغذية'},
  {id:'bathroom_set', section:'سباكة', name:'طقم أطقم حمام', unit:'طقم', qtyMode:'manual', defaultPrice:9000, note:'كرسي + حوض + خلاط'},
  {id:'heater', section:'سباكة', name:'سخان', unit:'عدد', qtyMode:'manual', defaultPrice:6500, note:''},
  {id:'ceramic_floor', section:'أرضيات', name:'سيراميك أرضيات (خامة)', unit:'م٢', qtyMode:'floor', defaultPrice:260, note:''},
  {id:'porcelain', section:'أرضيات', name:'بورسلين (خامة)', unit:'م٢', qtyMode:'manual', defaultPrice:600, note:''},
  {id:'marble', section:'أرضيات', name:'رخام (خامة + تركيب)', unit:'م٢', qtyMode:'manual', defaultPrice:900, note:'سلالم ونوافذ'},
  {id:'ceramic_labor', section:'أرضيات', name:'مصنعية تركيب سيراميك', unit:'م٢', qtyMode:'floor', defaultPrice:130, note:''},
  {id:'wall_ceramic', section:'حوائط', name:'سيراميك حوائط (خامة)', unit:'م٢', qtyMode:'manual', defaultPrice:240, note:'حمام ومطبخ'},
  {id:'putty_seal', section:'حوائط', name:'معجون + سيلر', unit:'م٢', qtyMode:'wall', defaultPrice:45, note:''},
  {id:'plastic_paint', section:'حوائط', name:'دهان بلاستيك (خامة)', unit:'م٢', qtyMode:'wall', defaultPrice:65, note:'٣ أوجه'},
  {id:'paint_labor', section:'حوائط', name:'مصنعية نقاشة', unit:'م٢', qtyMode:'wall', defaultPrice:85, note:''},
  {id:'wallpaper', section:'حوائط', name:'ورق حائط', unit:'م٢', qtyMode:'manual', defaultPrice:350, note:'اختياري'},
  {id:'gypsum', section:'أسقف', name:'جبس بورد (شامل التركيب)', unit:'م٢', qtyMode:'manual', defaultPrice:550, note:''},
  {id:'inner_door', section:'نجارة وألوميتال', name:'باب داخلي (شامل التركيب)', unit:'عدد', qtyMode:'manual', defaultPrice:12000, note:''},
  {id:'armored_door', section:'نجارة وألوميتال', name:'باب مصفح', unit:'عدد', qtyMode:'manual', defaultPrice:22000, note:''},
  {id:'aluminum_window', section:'نجارة وألوميتال', name:'شباك ألوميتال', unit:'م٢', qtyMode:'manual', defaultPrice:2800, note:''},
  {id:'kitchen', section:'نجارة وألوميتال', name:'مطبخ (متر طولي)', unit:'م.ط', qtyMode:'manual', defaultPrice:6500, note:'حسب الخامة'},
  {id:'transport', section:'مصاريف عامة', name:'نقل ومخلفات', unit:'مقطوعية', qtyMode:'manual', defaultPrice:8000, note:''},
  {id:'supervisor', section:'مصاريف عامة', name:'مشرف / مقاول عام', unit:'مقطوعية', qtyMode:'manual', defaultPrice:25000, note:'لو فيه'}
];


/* ===== getEffectiveCatalog ===== */
function getEffectiveCatalog(){
  const hidden = state.hiddenCatalogIds || [];
  const base = PRICE_CATALOG_DEFAULT.filter(i=>!hidden.includes(i.id));
  return [...base, ...(state.customCatalogItems||[])];
}


/* ===== renderCatalogEditor ===== */
function renderCatalogEditor(){
  const items = getEffectiveCatalog();
  document.getElementById('ce-list').innerHTML = items.map(item=>{
    const isCustom = (state.customCatalogItems||[]).some(c=>c.id===item.id);
    return `<div class="pd-row">
      <div class="pd-row-main">
        <div class="pd-row-title">${escapeHtml(item.name)} ${isCustom?'<span style="opacity:0.5;font-size:10px;">(مضاف)</span>':''}</div>
        <div class="pd-row-sub">${escapeHtml(item.section)} — ${escapeHtml(item.unit)} — ${fmtMoney(state.materialPrices[item.id] != null ? state.materialPrices[item.id] : item.defaultPrice)}</div>
      </div>
      <button type="button" class="qe-row-del" onclick="deleteCatalogItem('${item.id}')">✕</button>
    </div>`;
  }).join('');
}


/* ===== deleteCatalogItem ===== */
async function deleteCatalogItem(id){
  const isCustom = (state.customCatalogItems||[]).some(c=>c.id===id);
  if(isCustom){
    state.customCatalogItems = state.customCatalogItems.filter(c=>c.id!==id);
  }else{
    state.hiddenCatalogIds = [...(state.hiddenCatalogIds||[]), id];
  }
  renderCatalogEditor();
  await saveState();
  showToast('اتحذف البند من الكتالوج');
}


/* ===== addCatalogItem ===== */
async function addCatalogItem(){
  const name = document.getElementById('ceNewLabel').value.trim();
  const unit = document.getElementById('ceNewUnit').value.trim() || 'عدد';
  const price = parseFloat(document.getElementById('ceNewPrice').value) || 0;
  if(!name){ showToast('اكتب اسم البند'); return; }
  const id = 'custom_' + uid();
  state.customCatalogItems = [...(state.customCatalogItems||[]), { id, section:'بنود إضافية', name, unit, qtyMode:'manual', defaultPrice:price, note:'' }];
  state.materialPrices[id] = price;
  document.getElementById('ceNewLabel').value = '';
  document.getElementById('ceNewUnit').value = '';
  document.getElementById('ceNewPrice').value = '';
  renderCatalogEditor();
  await saveState();
  showToast('اتضاف البند للكتالوج');
}


/* ===== computeEstimateResult ===== */
function computeEstimateResult(draft){
  let totalFloor = 0, totalWall = 0, totalFloorWaste = 0;
  (draft.rooms || []).forEach(r=>{
    const floor = (r.l||0) * (r.w||0);
    const wall = 2 * ((r.l||0) + (r.w||0)) * (r.h||0);
    const floorWaste = floor * (1 + ((r.waste||0)/100));
    totalFloor += floor; totalWall += wall; totalFloorWaste += floorWaste;
  });

  let subtotal = 0;
  const sectionTotals = {};
  const boqRows = getEffectiveCatalog().map(item=>{
    let qty;
    if(item.qtyMode==='wall') qty = totalWall;
    else if(item.qtyMode==='floor') qty = totalFloorWaste;
    else qty = (draft.manualQty && draft.manualQty[item.id] != null) ? draft.manualQty[item.id] : 0;
    const price = (state.materialPrices && state.materialPrices[item.id] != null) ? state.materialPrices[item.id] : item.defaultPrice;
    const lineTotal = qty * price;
    subtotal += lineTotal;
    sectionTotals[item.section] = (sectionTotals[item.section] || 0) + lineTotal;
    return { item, qty, price, lineTotal };
  });

  const contingencyPercent = draft.contingencyPercent != null ? draft.contingencyPercent : 10;
  const contingencyAmt = subtotal * (contingencyPercent/100);
  const grandTotal = subtotal + contingencyAmt;

  return { totalFloor, totalWall, totalFloorWaste, boqRows, subtotal, contingencyAmt, contingencyPercent, grandTotal, sectionTotals };
}
