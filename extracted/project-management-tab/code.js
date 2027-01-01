/* ===== JS switchView/back wrappers for PM tab ===== */
/* ===================== 📋 إدارة المشاريع (بدل "تسعير سريع" في الشريط) ===================== */
{ const _sv = switchView; switchView = function(view){
  _sv(view);
  const pm = document.getElementById('view-pm');
  if(pm) pm.style.display = view==='pm' ? '' : 'none';
  document.getElementById('nav-pricing').classList.toggle('active', view==='pm' || view==='pricing');
  if(view==='pm') renderPmHub();
}; }
{ const _hb = window.ibtkarHandleBack; window.ibtkarHandleBack = function(){
  if(_hb && _hb()) return true;
  if(currentView==='pricing'){ switchView('pm'); return true; }
  return false;
}; }