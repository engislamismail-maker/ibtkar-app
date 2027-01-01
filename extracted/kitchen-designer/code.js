/* ===== JS مصمم المطبخ ===== */


/* =====================================================================================
   🍳 مصمم المطبخ (DRAFT) — ترسم الحيطان، ترص وحدات "ديناميك" عليها (تتعدل أبعادها
   وأدراجها وضلفها ورفوفها)، وفي الآخر: كات ليست لكل خامة، عدد الألواح ورسمة التقطيع،
   شريط اللزق، المفصلات، المجاري، الرجول، المقابض/الجولا، المسامير — والتسعير.
   كل الأبعاد بالسنتيمتر.
   ===================================================================================== */
const KW_DEFAULT = {
  board: { L: 280, W: 122 },            // مقاس اللوح
  carcassT: 1.8, frontT: 1.8, backT: 0.3, drawerT: 1.8,
  kerf: 0.4, trim: 1,                    // سلاح المنشار + تشذيب حرف اللوح
  legH: 10, baseH: 90, baseD: 60, wallH: 72, wallD: 32, tallH: 220, wallBottom: 150,
  gap: 0.3,                              // الفاصل بين الضلف
  system: 'handle',                      // handle | gola
  golaGap: 3,
  railW: 10,                             // مرابط السقف في السفلي
  slideClear: 1.3,                       // خلوص المجرى على كل جنب
  runners: [30, 35, 40, 45, 50, 55],
  edgeWaste: 10,                         // ٪ هالك الشريط
  screwsPerJoint: 4,
  legsPerUnit: 4, legsWide: 6, wideFrom: 90,
  glassFrame: 7                          // برواز ضلفة الزجاج
};
const KP_DEFAULT = { carcass: 1800, front: 2600, back: 450, drawer: 1800, edgeThin: 6, edgeThick: 18, hinge: 45, flap: 350, slide: 220, leg: 25, handle: 60, gola: 350, pin: 1, screw: 1.5, worktop: 3500, plinth: 180, glass: 900, labor: 15, profit: 20 };
const KU = {
  'base-doors':  { label:'سفلي ضلف', row:'base', ic:'🚪', def:{ w:60, doors:2, shelves:1 } },
  'base-drawers':{ label:'سفلي أدراج', row:'base', ic:'🗄️', def:{ w:60, drawers:3, dh:[] } },
  'base-combo':  { label:'درج + ضلف', row:'base', ic:'🧰', def:{ w:60, drawerH:20, doors:2, shelves:1 } },
  'sink':        { label:'وحدة حوض', row:'base', ic:'🚰', def:{ w:80, doors:2 } },
  'corner':      { label:'ركنة سفلي', row:'base', ic:'📐', def:{ w:100, blind:50, doors:1, shelves:1 } },
  'wall-doors':  { label:'علوي ضلف', row:'wall', ic:'🚪', def:{ w:60, doors:2, shelves:2, glass:false } },
  'wall-flap':   { label:'علوي قلاب', row:'wall', ic:'⬆️', def:{ w:80, h:36 } },
  'open':        { label:'رفوف مفتوحة', row:'wall', ic:'📚', def:{ w:30, shelves:2 } },
  'tall-pantry': { label:'دولاب طويل', row:'tall', ic:'🗄️', def:{ w:60, doors:2, shelves:4 } },
  'tall-oven':   { label:'طويل فرن', row:'tall', ic:'🔥', def:{ w:60, ovenH:60, drawers:2 } },
  'filler':      { label:'فلر', row:'base', ic:'▮', def:{ w:5 } }
};
const KITCHEN_LAYOUTS = { I:['حيطة أ'], L:['حيطة أ','حيطة ب'], U:['حيطة أ','حيطة ب','حيطة ج'], II:['حيطة أ','حيطة ب (قصادها)'] };

function kwS(){ state.settings = state.settings || {}; const s = state.settings.kitchenWorkshop = Object.assign({}, KW_DEFAULT, state.settings.kitchenWorkshop || {}); s.board = Object.assign({}, KW_DEFAULT.board, s.board || {}); return s; }
function kwP(){ state.settings = state.settings || {}; return state.settings.kitchenPrices2 = Object.assign({}, KP_DEFAULT, state.settings.kitchenPrices2 || {}); }
{ const _n3 = normalizeState; normalizeState = function(){ _n3(); state.kitchens = state.kitchens || [];
  state.kitchens.forEach(k=>{ k.walls = k.walls || []; k.units = k.units || []; k.walls.forEach(w=>{ w.openings = w.openings || []; }); k.units.forEach(u=>{ if(u.dh && !Array.isArray(u.dh)) u.dh = Object.values(u.dh); }); }); }; }

let kz = { id:null, tab:'walls', wall:null, sel:null };
function kCur(){ return (state.kitchens||[]).find(k=>k.id===kz.id); }
let kSaveT = null;
function kSave(){ clearTimeout(kSaveT); kSaveT = setTimeout(()=> saveState(), 600); }
const r1 = n=> Math.round(n*10)/10;

/* ---------- الأبعاد الفعلية لكل وحدة ---------- */
function kDims(u){
  const S = kwS(), t = KU[u.type] || {};
  const row = t.row;
  const H = u.h || (row==='wall' ? S.wallH : row==='tall' ? S.tallH : S.baseH);
  const D = u.d || (row==='wall' ? S.wallD : S.baseD);
  const legs = row==='wall' ? 0 : S.legH;
  return { W: u.w, H, D, Hc: H - legs, Dc: D - S.frontT, legs, row };
}
function kDrawerHeights(u, Hc){
  const n = Math.max(1, Math.min(6, u.drawers || 3));
  let dh = (u.dh||[]).slice(0, n).map(Number).filter(x=>x>0);
  if(dh.length !== n){ const each = r1(Hc / n); dh = Array(n).fill(each); dh[0] = r1(Hc - each*(n-1)); }
  return dh;
}

/* ---------- القطع والإكسسوارات لكل وحدة ---------- */
function kParts(u, code){
  const S = kwS(), t = S.carcassT, g = S.gap, d = kDims(u), out = [], hw = {};
  const add = (mat, name, L, W, qty, thin, thick)=> out.push({ mat, name, L: r1(L), W: r1(W), qty, unit: code, thin: thin || [], thick: thick || [] });
  const inc = (k, n)=>{ hw[k] = (hw[k]||0) + n; };
  const hingesFor = h=> h<=90 ? 2 : h<=150 ? 3 : h<=200 ? 4 : 5;
  const iw = d.W - 2*t;
  const box = (opts)=>{
    add('carcass','جنب', d.Hc, d.Dc, 2, [d.Hc]);
    add('carcass','قاعدة', iw, d.Dc, 1, [iw]);
    if(opts.rails){ add('carcass','مربط سقف', iw, S.railW, 2, [iw]); }
    else add('carcass','سقف', iw, d.Dc, 1, [iw]);
    add('back','ظهر HDF', d.W - 0.4, d.Hc - 0.4, 1);
    inc('screwJoints', 4 + (opts.rails ? 2 : 0));
    inc('backNails', Math.ceil(2*(d.W + d.Hc) / 10));
    if(d.legs){ inc('legs', d.W > S.wideFrom ? S.legsWide : S.legsPerUnit); }
  };
  const shelves = (n, depthCut)=>{ if(n>0){ add('carcass','رف', iw - 0.2, d.Dc - (depthCut||2), n, [iw - 0.2]); inc('pins', 4*n); } };
  const doors = (n, h, w, glass)=>{
    n = Math.max(1, n|0); const dw = (w - g*n) / n;
    for(let i=0;i<n;i++){
      if(glass){
        add('front','برواز ضلفة زجاج', h, dw, 1, [], [h, h, dw, dw]);
        inc('glassM2', Math.max(0,(dw-2*S.glassFrame))*Math.max(0,(h-2*S.glassFrame))/10000);
      } else add('front','ضلفة', h, dw, 1, [], [h, h, dw, dw]);
      inc('hinges', hingesFor(h)); inc('handles', S.system==='handle' ? 1 : 0);
    }
  };
  const drawer = (frontH, w)=>{
    const fh = frontH - g;
    add('front','وش درج', fh, w - g, 1, [], [fh, fh, w - g, w - g]);
    const rl = [...S.runners].reverse().find(x=> x <= d.Dc - 3) || S.runners[0];
    const bh = Math.max(8, Math.round(fh - 6));
    const bw = iw - 2*S.slideClear;
    add('drawer','جنب درج', rl, bh, 2, [rl]);
    add('drawer','ضهر/قدام درج', bw - 2*S.drawerT, bh, 2, [bw - 2*S.drawerT]);
    add('back','قاعدة درج HDF', bw, rl, 1);
    inc('slide' + rl, 1); inc('handles', S.system==='handle' ? 1 : 0); inc('screwJoints', 4);
  };
  const golaTop = ()=>{ if(S.system==='gola') inc('golaM', d.W/100); };
  const topGap = S.system==='gola' ? S.golaGap : 0;
  switch(u.type){
    case 'base-doors': box({ rails:true }); shelves(u.shelves); doors(u.doors, d.Hc - g - topGap, d.W); golaTop(); break;
    case 'sink': box({ rails:true }); doors(u.doors, d.Hc - g - topGap, d.W); golaTop(); break;
    case 'base-drawers': {
      box({ rails:true }); golaTop();
      const dh = kDrawerHeights(u, d.Hc - topGap);
      dh.forEach((h,i)=>{ drawer(h, d.W); if(S.system==='gola' && i>0) inc('golaM', d.W/100); });
      break; }
    case 'base-combo': {
      box({ rails:true }); golaTop(); shelves(u.shelves);
      const dh = u.drawerH || 20; drawer(dh, d.W);
      add('carcass','فاصل تحت الدرج', iw, d.Dc, 1, [iw]); inc('screwJoints', 2);
      doors(u.doors, d.Hc - dh - g - topGap, d.W); if(S.system==='gola') inc('golaM', d.W/100);
      break; }
    case 'corner': {
      box({ rails:true }); shelves(u.shelves); golaTop();
      const blind = Math.min(u.blind || 50, d.W - 20);
      add('front','ستارة ركنة (أعمى)', d.Hc - g - topGap, blind, 1, [], [d.Hc, blind]);
      doors(u.doors, d.Hc - g - topGap, d.W - blind);
      break; }
    case 'wall-doors': box({}); shelves(u.shelves); doors(u.doors, d.Hc - g, d.W, !!u.glass); break;
    case 'wall-flap': {
      box({}); const h = d.Hc - g;
      add('front','ضلفة قلاب', h, d.W - g, 1, [], [h, h, d.W - g, d.W - g]);
      inc('flap', 1); inc('hinges', d.W > 90 ? 3 : 2); inc('handles', S.system==='handle' ? 1 : 0);
      break; }
    case 'open': box({}); shelves(u.shelves, 0); break;
    case 'tall-pantry': {
      box({}); shelves(u.shelves);
      const lower = r1((d.Hc - g) * 0.6), upper = r1(d.Hc - g - lower);
      add('carcass','رف ثابت', iw, d.Dc, 1, [iw]); inc('screwJoints', 2);
      doors(u.doors, lower - g, d.W); doors(u.doors, upper, d.W);
      break; }
    case 'tall-oven': {
      box({});
      const n = Math.max(1, u.drawers || 2), dh = 18, below = n*dh, ovenH = u.ovenH || 60;
      add('carcass','رف ثابت (حوالين الفرن)', iw, d.Dc, 2, [iw, iw]); inc('screwJoints', 4);
      for(let i=0;i<n;i++) drawer(dh, d.W);
      const upper = d.Hc - below - ovenH - 2*t - g;
      if(upper > 15){ shelves(1); doors(1, upper, d.W); }
      break; }
    case 'filler': add('front','فلر', d.Hc, d.W, 1, [], [d.Hc, d.Hc]); break;
  }
  return { parts: out.filter(p=> p.qty > 0 && p.L > 0), hw };
}

/* ---------- ترتيب الوحدات على الحيطة ---------- */
function kLayoutWall(k, wall){
  const S = kwS();
  const units = k.units.filter(u=> u.wallId===wall.id);
  const base = units.filter(u=> KU[u.type] && KU[u.type].row!=='wall').sort((a,b)=> a.order-b.order);
  const wallRow = units.filter(u=> KU[u.type] && KU[u.type].row==='wall').sort((a,b)=> a.order-b.order);
  const pos = {}; let x = 0;
  base.forEach(u=>{ x += (u.gap||0); pos[u.id] = { x, w:u.w }; x += u.w; });
  const tallSpans = base.filter(u=> KU[u.type].row==='tall').map(u=> [pos[u.id].x, pos[u.id].x + u.w]);
  let y = 0;
  wallRow.forEach(u=>{
    y += (u.gap||0);
    let moved = true;
    while(moved){ moved = false; for(const [a,b] of tallSpans){ if(y < b && y + u.w > a){ y = b; moved = true; } } }
    pos[u.id] = { x:y, w:u.w }; y += u.w;
  });
  return { base, wallRow, pos, baseEnd: x, wallEnd: y };
}

/* ---------- رص القطع على الألواح ---------- */
function kNest(parts){
  const S = kwS(), BL = S.board.L - 2*S.trim, BW = S.board.W - 2*S.trim, k = S.kerf;
  const items = [];
  parts.forEach(p=>{ for(let i=0;i<p.qty;i++) items.push({ ...p, a: Math.max(p.L,p.W), b: Math.min(p.L,p.W) }); });
  items.sort((x,y)=> y.b - x.b || y.a - x.a);
  const sheets = [], tooBig = [];
  for(const it of items){
    if(!(it.a <= BL && it.b <= BW)){ tooBig.push(it); continue; }
    let placed = false;
    for(const sh of sheets){
      for(const row of sh.rows){
        if(it.b <= row.h && row.used + it.a <= BL){ sh.items.push({ ...it, x: row.used, y: row.y, w: it.a, h: it.b }); row.used += it.a + k; placed = true; break; }
      }
      if(placed) break;
      if(sh.nextY + it.b <= BW){ const row = { y: sh.nextY, h: it.b, used: 0 }; sh.rows.push(row); sh.nextY += it.b + k;
        sh.items.push({ ...it, x: 0, y: row.y, w: it.a, h: it.b }); row.used = it.a + k; placed = true; break; }
    }
    if(!placed){ const sh = { rows: [{ y:0, h: it.b, used: it.a + k }], nextY: it.b + k, items: [{ ...it, x:0, y:0, w: it.a, h: it.b }] }; sheets.push(sh); }
  }
  const area = items.reduce((s,i)=> s + i.a*i.b, 0);
  const eff = sheets.length ? Math.round(area / (sheets.length * S.board.L * S.board.W) * 100) : 0;
  return { sheets, eff, tooBig, BL, BW };
}

/* ---------- الحساب الكامل ---------- */
const KMAT = { carcass:'بدن', front:'ضلف ووشوش', drawer:'صناديق أدراج', back:'ظهر وقواعد HDF' };
function kCompute(k){
  const S = kwS(), P = kwP();
  const all = [], hw = {}; let worktop = 0, plinth = 0;
  const codeOf = {}; let n = 0;
  k.walls.forEach((w, wi)=>{
    const L = kLayoutWall(k, w);
    [...L.base, ...L.wallRow].forEach(u=>{ n++; codeOf[u.id] = String.fromCharCode(65+wi) + n; });
    L.base.forEach(u=>{ if(KU[u.type].row==='base'){ worktop += u.w; plinth += u.w; } });
  });
  k.units.forEach(u=>{
    if(!KU[u.type] || !codeOf[u.id]) return;
    const r = kParts(u, codeOf[u.id]);
    all.push(...r.parts); Object.entries(r.hw).forEach(([key,v])=>{ hw[key] = (hw[key]||0) + v; });
  });
  // نفس القطعة بنفس المقاس تتجمع
  const grouped = {};
  all.forEach(p=>{ const key = [p.mat, p.name, Math.max(p.L,p.W), Math.min(p.L,p.W)].join('|');
    const gp = grouped[key] = grouped[key] || { ...p, L: Math.max(p.L,p.W), W: Math.min(p.L,p.W), qty: 0, units: new Set(), thin: p.thin, thick: p.thick };
    gp.qty += p.qty; gp.units.add(p.unit); });
  const list = Object.values(grouped).map(g=>({ ...g, units: [...g.units].join(' ') }));
  const byMat = {}; Object.keys(KMAT).forEach(m=> byMat[m] = list.filter(p=>p.mat===m).sort((a,b)=> b.L - a.L));
  const nests = {}; Object.keys(KMAT).forEach(m=>{ if(byMat[m].length) nests[m] = kNest(byMat[m]); });
  const waste = 1 + S.edgeWaste/100;
  const thinM = all.reduce((s,p)=> s + p.qty * p.thin.reduce((a,b)=>a+b,0), 0) / 100 * waste;
  const thickM = all.reduce((s,p)=> s + p.qty * p.thick.reduce((a,b)=>a+b,0), 0) / 100 * waste;
  const slides = Object.keys(hw).filter(x=> x.startsWith('slide')).map(x=>({ len: +x.slice(5), n: hw[x] })).sort((a,b)=>a.len-b.len);
  const screws = (hw.screwJoints||0) * S.screwsPerJoint + (hw.hinges||0)*4 + slides.reduce((s,x)=>s+x.n,0)*12 + (hw.legs||0)*4 + (hw.handles||0)*2;
  const items = [
    ['🪵', 'ألواح بدن ' + S.carcassT*10 + ' ملي', nests.carcass ? nests.carcass.sheets.length : 0, 'لوح', P.carcass],
    ['🪵', 'ألواح ضلف ' + S.frontT*10 + ' ملي', nests.front ? nests.front.sheets.length : 0, 'لوح', P.front],
    ['🪵', 'ألواح صناديق أدراج', nests.drawer ? nests.drawer.sheets.length : 0, 'لوح', P.drawer],
    ['🪵', 'ألواح HDF ' + S.backT*10 + ' ملي', nests.back ? nests.back.sheets.length : 0, 'لوح', P.back],
    ['➖', 'شريط لزق رفيع (حرف البدن)', Math.ceil(thinM), 'متر', P.edgeThin],
    ['➖', 'شريط لزق تخين (الضلف والوشوش)', Math.ceil(thickM), 'متر', P.edgeThick],
    ['🔩', 'مفصلات', hw.hinges||0, 'عدد', P.hinge],
    ['⬆️', 'مكابس قلاب', hw.flap||0, 'عدد', P.flap],
    ...slides.map(s=> ['↔️', `مجاري أدراج ${s.len} سم`, s.n, 'جوز', P.slide]),
    ['🦵', 'رجول', hw.legs||0, 'عدد', P.leg],
    S.system==='gola' ? ['➖', 'بروفايل جولا', r1(hw.golaM||0), 'متر', P.gola] : ['✋', 'مقابض', hw.handles||0, 'عدد', P.handle],
    ['📌', 'بنوز رفوف', hw.pins||0, 'عدد', P.pin],
    ['🔩', 'مسامير (تجميع + تركيب إكسسوار)', screws, 'عدد', P.screw],
    ['📍', 'مسامير ظهر', hw.backNails||0, 'عدد', 0],
    ['🪨', 'رخامة (طول الوحدات السفلية)', r1(worktop/100), 'متر طولي', P.worktop],
    ['▬', 'وزرة', r1(plinth/100), 'متر طولي', P.plinth],
    ['🔲', 'زجاج ضلف', r1(hw.glassM2||0), 'م²', P.glass]
  ].filter(x=> x[2] > 0);
  const materials = items.reduce((s,x)=> s + x[2]*x[4], 0);
  const labor = materials * (P.labor||0)/100, profit = (materials + labor) * (P.profit||0)/100;
  return { byMat, nests, items, materials, labor, profit, total: materials + labor + profit, codeOf, units: k.units.length, thinM, thickM };
}

/* ---------- الرسومات ---------- */
function kPlanSvg(k){
  const S = kwS(), walls = k.walls; if(!walls.length) return '';
  const pts = []; let x = 0, y = 0, dir = 0; const segs = [];
  const dirs = [[1,0],[0,1],[-1,0],[0,-1]];
  walls.forEach((w,i)=>{
    if(k.layout==='II' && i===1){ const prev = segs[0]; segs.push({ w, x1: prev.x1, y1: prev.y1 + 300, x2: prev.x1 + w.length, y2: prev.y1 + 300, dir:[1,0], flip:true }); return; }
    const [dx,dy] = dirs[dir]; segs.push({ w, x1:x, y1:y, x2: x + dx*w.length, y2: y + dy*w.length, dir:[dx,dy] });
    x += dx*w.length; y += dy*w.length; dir = (dir+1)%4;
  });
  const xs = segs.flatMap(s=>[s.x1,s.x2]), ys = segs.flatMap(s=>[s.y1,s.y2]);
  const minX = Math.min(...xs)-20, minY = Math.min(...ys)-20, W = Math.max(...xs)-minX+20, H = Math.max(...ys)-minY+80;
  const inner = (s)=>{ const [dx,dy] = s.dir; return s.flip ? [0,-1] : [-dy, dx]; };
  let svg = '';
  segs.forEach((s)=>{
    const L = kLayoutWall(k, s.w), [nx,ny] = inner(s), [dx,dy] = s.dir;
    L.base.forEach(u=>{ const p = L.pos[u.id], dpt = kDims(u).D;
      const ax = s.x1 + dx*p.x, ay = s.y1 + dy*p.x, bx = ax + dx*u.w, by = ay + dy*u.w;
      const poly = [[ax,ay],[bx,by],[bx+nx*dpt,by+ny*dpt],[ax+nx*dpt,ay+ny*dpt]].map(q=>q.join(',')).join(' ');
      svg += `<polygon points="${poly}" fill="${u.id===kz.sel ? '#F3D9C4' : (KU[u.type].row==='tall' ? '#E7D9DD' : '#F8EEF0')}" stroke="#C2547A" stroke-width="1.2"/>`; });
    svg += `<line x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}" stroke="#2E2A2C" stroke-width="6" stroke-linecap="square"/>`;
    s.w.openings.forEach(o=>{ const ax = s.x1 + dx*o.from, ay = s.y1 + dy*o.from; svg += `<line x1="${ax}" y1="${ay}" x2="${ax+dx*o.width}" y2="${ay+dy*o.width}" stroke="${o.type==='door' ? '#D59663' : '#7FB3D5'}" stroke-width="6"/>`; });
    svg += `<text x="${(s.x1+s.x2)/2 - nx*22}" y="${(s.y1+s.y2)/2 - ny*22 + 6}" font-size="22" text-anchor="middle" fill="#6B6467">${escapeHtml(s.w.name)} · ${s.w.length}</text>`;
  });
  return `<svg viewBox="${minX} ${minY} ${W} ${H}" class="k-svg" style="max-height:260px">${svg}</svg>`;
}
function kElevSvg(k, wall){
  const S = kwS(), L = kLayoutWall(k, wall), Wl = Math.max(wall.length, L.baseEnd, L.wallEnd), Ht = Math.max(S.tallH, S.wallBottom + S.wallH) + 10;
  let svg = `<rect x="0" y="0" width="${Wl}" height="${Ht}" fill="#fff"/>`;
  const Y = h=> Ht - h;
  wall.openings.forEach(o=>{ const b = o.type==='door' ? 0 : (o.bottom||100), t = o.type==='door' ? 210 : (o.top||200);
    svg += `<rect x="${o.from}" y="${Y(t)}" width="${o.width}" height="${t-b}" fill="${o.type==='door' ? '#FBE8D2' : '#DCEBF5'}" stroke="#9BB" stroke-dasharray="4 3"/><text x="${o.from + o.width/2}" y="${Y(t)+18}" font-size="14" text-anchor="middle" fill="#6B6467">${o.type==='door' ? 'باب' : 'شباك'}</text>`; });
  const draw = (u, x, bottom)=>{
    const d = kDims(u), sel = u.id===kz.sel, top = bottom + d.H;
    svg += `<g onclick="kSelect('${u.id}')" style="cursor:pointer">`;
    if(d.legs) svg += `<rect x="${x+3}" y="${Y(bottom+d.legs)}" width="${u.w-6}" height="${d.legs}" fill="#2E2A2C" opacity=".85"/>`;
    const cb = bottom + d.legs;
    svg += `<rect x="${x}" y="${Y(top)}" width="${u.w}" height="${d.Hc}" fill="${sel ? '#F3D9C4' : '#F8EEF0'}" stroke="${sel ? '#D59663' : '#C2547A'}" stroke-width="${sel ? 3 : 1.5}"/>`;
    const line = (yy)=> svg += `<line x1="${x}" y1="${Y(yy)}" x2="${x+u.w}" y2="${Y(yy)}" stroke="#C2547A" stroke-width="1"/>`;
    const vline = (xx, y1, y2)=> svg += `<line x1="${xx}" y1="${Y(y1)}" x2="${xx}" y2="${Y(y2)}" stroke="#C2547A" stroke-width="1"/>`;
    const doorsV = (n, y1, y2, x0, w0)=>{ for(let i=1;i<n;i++) vline(x0 + w0*i/n, y1, y2); };
    switch(u.type){
      case 'base-drawers': { let yy = top; kDrawerHeights(u, d.Hc).forEach((h,i)=>{ yy -= h; if(i < (u.drawers||3)-1) line(yy); svg += `<line x1="${x+u.w/2-8}" y1="${Y(yy+h-6)}" x2="${x+u.w/2+8}" y2="${Y(yy+h-6)}" stroke="#2E2A2C" stroke-width="2"/>`; }); break; }
      case 'base-combo': line(top - (u.drawerH||20)); doorsV(u.doors||2, cb, top-(u.drawerH||20), x, u.w); break;
      case 'corner': vline(x + Math.min(u.blind||50, u.w-20), cb, top); break;
      case 'tall-pantry': { const lower = cb + d.Hc*0.6; line(lower); doorsV(u.doors||2, cb, top, x, u.w); break; }
      case 'tall-oven': { const n = u.drawers||2; let yy = cb; for(let i=0;i<n;i++){ yy += 18; line(yy); } svg += `<rect x="${x+4}" y="${Y(yy+(u.ovenH||60))}" width="${u.w-8}" height="${u.ovenH||60}" fill="#2E2A2C" opacity=".75"/>`; line(yy+(u.ovenH||60)); break; }
      case 'wall-flap': break;
      case 'open': for(let i=1;i<=(u.shelves||2);i++) line(cb + d.Hc*i/((u.shelves||2)+1)); break;
      case 'filler': break;
      default: doorsV(u.doors||1, cb, top, x, u.w);
    }
    if(u.glass) svg += `<rect x="${x+7}" y="${Y(top-7)}" width="${u.w-14}" height="${d.Hc-14}" fill="#DCEBF5" opacity=".6"/>`;
    svg += `<text x="${x+u.w/2}" y="${Y(top) - 6}" font-size="13" text-anchor="middle" fill="#2E2A2C">${u.w}</text></g>`;
  };
  L.base.forEach(u=> draw(u, L.pos[u.id].x, 0));
  L.wallRow.forEach(u=> draw(u, L.pos[u.id].x, S.wallBottom));
  svg += `<line x1="0" y1="${Ht}" x2="${Wl}" y2="${Ht}" stroke="#2E2A2C" stroke-width="3"/>`;
  if(wall.length < Wl) svg += `<rect x="${wall.length}" y="0" width="${Wl-wall.length}" height="${Ht}" fill="#C2547A" opacity=".12"/>`;
  return `<svg viewBox="-10 -24 ${Wl+20} ${Ht+34}" class="k-svg">${svg}<text x="${Wl/2}" y="-8" font-size="16" text-anchor="middle" fill="#6B6467">${escapeHtml(wall.name)} — ${wall.length} سم</text></svg>`;
}
function kSheetSvg(sh, nest, i, total){
  const S = kwS();
  let svg = `<rect x="0" y="0" width="${S.board.L}" height="${S.board.W}" fill="#F5F1EC" stroke="#2E2A2C" stroke-width="1"/>`;
  sh.items.forEach(it=>{ const x = it.x + S.trim, y = it.y + S.trim;
    svg += `<rect x="${x}" y="${y}" width="${it.w}" height="${it.h}" fill="#fff" stroke="#C2547A" stroke-width=".6"/>`;
    if(it.w > 14 && it.h > 7) svg += `<text x="${x+it.w/2}" y="${y+it.h/2+2}" font-size="${Math.min(7, it.h/3)}" text-anchor="middle" fill="#2E2A2C">${it.a}×${it.b}</text>`;
  });
  return `<div class="k-sheet"><div class="hint">لوح ${i+1} من ${total}</div><svg viewBox="-2 -2 ${S.board.L+4} ${S.board.W+4}">${svg}</svg></div>`;
}

/* ---------- الشاشات ---------- */
function openKitchenDesigner(){ kz = { id:null, tab:'list', wall:null, sel:null }; kRender(); document.getElementById('overlay-kitchen-designer').classList.add('show'); }
function kNew(){
  const k = { id: uid(), name: 'مطبخ جديد', projectId: '', layout: 'L', walls: [], units: [], createdAt: new Date().toISOString() };
  KITCHEN_LAYOUTS.L.forEach((n,i)=> k.walls.push({ id: uid(), name: n, length: i ? 240 : 320, openings: [] }));
  state.kitchens = state.kitchens || []; state.kitchens.unshift(k);
  kz = { id: k.id, tab:'walls', wall: k.walls[0].id, sel: null }; kSave(); kRender();
}
function kOpen(id){ const k = (state.kitchens||[]).find(x=>x.id===id); if(!k) return; kz = { id, tab:'units', wall: (k.walls[0]||{}).id, sel:null }; kRender(); }
async function kDelete(id){ if(!(await v2Confirm('تمسح المطبخ ده؟', 'امسح', 'لا'))) return; state.kitchens = state.kitchens.filter(x=>x.id!==id); kSave(); kRender(); }
function kTab(t){ kz.tab = t; kRender(); }
function kSet(path, val){ const k = kCur(); if(!k) return; const parts = path.split('.'); let o = k; for(let i=0;i<parts.length-1;i++) o = o[parts[i]]; o[parts[parts.length-1]] = val; kSave(); kRender(); }
function kLayout(l){
  const k = kCur(); k.layout = l;
  const names = KITCHEN_LAYOUTS[l];
  while(k.walls.length < names.length) k.walls.push({ id: uid(), name: names[k.walls.length], length: 240, openings: [] });
  if(k.walls.length > names.length){ const gone = k.walls.splice(names.length).map(w=>w.id); k.units = k.units.filter(u=> !gone.includes(u.wallId)); }
  k.walls.forEach((w,i)=> w.name = names[i]);
  if(!k.walls.some(w=>w.id===kz.wall)) kz.wall = k.walls[0].id;
  kSave(); kRender();
}
function kWallLen(id, v){ const w = kCur().walls.find(x=>x.id===id); w.length = Math.max(30, parseFloat(v)||0); kSave(); kRender(); }
function kAddOpening(id, type){ const w = kCur().walls.find(x=>x.id===id); w.openings.push({ id: uid(), type, from: 20, width: type==='door' ? 90 : 120, bottom: 100, top: 200 }); kSave(); kRender(); }
function kOpenSet(wid, oid, key, v){ const o = kCur().walls.find(x=>x.id===wid).openings.find(x=>x.id===oid); o[key] = parseFloat(v)||0; kSave(); kRender(); }
function kOpenDel(wid, oid){ const w = kCur().walls.find(x=>x.id===wid); w.openings = w.openings.filter(x=>x.id!==oid); kSave(); kRender(); }
function kAddUnit(type){
  const k = kCur(); const t = KU[type]; if(!k || !kz.wall) return;
  const rowUnits = k.units.filter(u=> u.wallId===kz.wall && ((KU[u.type].row==='wall') === (t.row==='wall')));
  const u = { id: uid(), wallId: kz.wall, type, order: rowUnits.length ? Math.max(...rowUnits.map(x=>x.order)) + 1 : 0, ...JSON.parse(JSON.stringify(t.def)) };
  k.units.push(u); kz.sel = u.id; kSave(); kRender();
}
function kSelect(id){ kz.sel = id; if(kz.tab!=='units') kz.tab = 'units'; kRender(); }
function kU(){ const k = kCur(); return k && k.units.find(u=>u.id===kz.sel); }
function kStep(key, delta, min, max){ const u = kU(); if(!u) return; const d = kDims(u); const cur = u[key] != null ? u[key] : (key==='h' ? d.H : key==='d' ? d.D : 0); u[key] = Math.max(min, Math.min(max, r1(cur + delta))); if(key==='drawers') u.dh = []; kSave(); kRender(); }
function kVal(key, v, min, max){ const u = kU(); if(!u) return; u[key] = Math.max(min, Math.min(max, parseFloat(v)||min)); if(key==='drawers') u.dh = []; kSave(); kRender(); }
function kDh(i, v){ const u = kU(); const d = kDims(u); const dh = kDrawerHeights(u, d.Hc); dh[i] = parseFloat(v)||dh[i];
  // اللي فاضل يتوزع على الباقي عشان المجموع يفضل قد ارتفاع البدن
  const rest = d.Hc - dh.slice(0, i+1).reduce((a,b)=>a+b,0), after = dh.length - i - 1;
  if(after > 0) for(let j=i+1;j<dh.length;j++) dh[j] = r1(rest/after);
  u.dh = dh; kSave(); kRender(); }
function kToggle(key){ const u = kU(); u[key] = !u[key]; kSave(); kRender(); }
function kMove(dir){ const k = kCur(), u = kU(); if(!u) return; const isWall = KU[u.type].row==='wall';
  const row = k.units.filter(x=> x.wallId===u.wallId && ((KU[x.type].row==='wall')===isWall)).sort((a,b)=>a.order-b.order);
  const i = row.indexOf(u), j = i + dir; if(j<0 || j>=row.length) return; const o = row[j].order; row[j].order = u.order; u.order = o; kSave(); kRender(); }
function kDup(){ const k = kCur(), u = kU(); if(!u) return; const c = JSON.parse(JSON.stringify(u)); c.id = uid(); c.order = u.order + 0.5; k.units.push(c);
  const isWall = KU[u.type].row==='wall'; k.units.filter(x=> x.wallId===u.wallId && ((KU[x.type].row==='wall')===isWall)).sort((a,b)=>a.order-b.order).forEach((x,i)=> x.order = i); kz.sel = c.id; kSave(); kRender(); }
function kDel(){ const k = kCur(); k.units = k.units.filter(x=>x.id!==kz.sel); kz.sel = null; kSave(); kRender(); }

function kStepper(label, key, val, step, min, max, unit){
  return `<div class="k-step"><span>${label}</span><div><button type="button" onclick="kStep('${key}',${-step},${min},${max})">−</button>
    <input type="number" inputmode="decimal" value="${val}" onchange="kVal('${key}',this.value,${min},${max})"><button type="button" onclick="kStep('${key}',${step},${min},${max})">+</button>${unit ? `<small>${unit}</small>` : ''}</div></div>`;
}
function kUnitEditor(u){
  const t = KU[u.type], d = kDims(u);
  let h = `<div class="k-ed"><div class="k-ed-h"><b>${t.ic} ${t.label}</b><span class="hint">${d.W}×${d.H}×${d.D}</span></div>`;
  h += kStepper('العرض', 'w', u.w, 5, 5, 200, 'سم');
  if(u.type!=='filler') { h += kStepper('الارتفاع', 'h', d.H, 1, 20, 260, 'سم'); h += kStepper('العمق', 'd', d.D, 1, 10, 80, 'سم'); }
  if(u.gap || true) h += kStepper('مسافة قبلها', 'gap', u.gap||0, 5, 0, 400, 'سم');
  if('doors' in t.def) h += kStepper('عدد الضلف', 'doors', u.doors||1, 1, 1, 4);
  if('shelves' in t.def) h += kStepper('عدد الرفوف', 'shelves', u.shelves||0, 1, 0, 8);
  if('drawerH' in t.def) h += kStepper('ارتفاع الدرج', 'drawerH', u.drawerH||20, 1, 10, 40, 'سم');
  if('blind' in t.def) h += kStepper('الجزء الأعمى', 'blind', u.blind||50, 5, 20, 100, 'سم');
  if('ovenH' in t.def) h += kStepper('فتحة الفرن', 'ovenH', u.ovenH||60, 1, 45, 90, 'سم');
  if(u.type==='base-drawers'){
    h += kStepper('عدد الأدراج', 'drawers', u.drawers||3, 1, 1, 6);
    const dh = kDrawerHeights(u, d.Hc);
    h += `<div class="k-dh"><span class="hint">ارتفاع كل درج من فوق لتحت (المجموع ${r1(d.Hc)} سم):</span>${dh.map((x,i)=>`<label>درج ${i+1}<input type="number" inputmode="decimal" value="${x}" onchange="kDh(${i},this.value)"></label>`).join('')}</div>`;
  }
  if(u.type==='tall-oven') h += kStepper('أدراج تحت الفرن', 'drawers', u.drawers||2, 1, 0, 4);
  if(u.type==='wall-doors') h += `<label class="checkbox-label"><input type="checkbox" ${u.glass?'checked':''} onchange="kToggle('glass')"> ضلف زجاج</label>`;
  h += `<div class="k-ed-acts"><button type="button" class="btn btn-ghost btn-sm" onclick="kMove(1)">➡️</button><button type="button" class="btn btn-ghost btn-sm" onclick="kMove(-1)">⬅️</button>
    <button type="button" class="btn btn-ghost btn-sm" onclick="kDup()">نسخة</button><button type="button" class="btn btn-ghost btn-sm" onclick="kDel()">🗑️ مسح</button></div></div>`;
  return h;
}
function kRender(){
  const body = document.getElementById('kd-body'); if(!body) return;
  const head = document.getElementById('kd-head');
  if(kz.tab==='list' || !kCur()){
    head.innerHTML = `<h2>🍳 مصمم المطبخ</h2><div class="sub">ارسم الحيطان، رص الوحدات، وخد الكات ليست والإكسسوارات والتسعير.</div>`;
    const list = state.kitchens || [];
    body.innerHTML = `<button type="button" class="btn btn-primary btn-full" onclick="kNew()">+ مطبخ جديد</button>
      <div style="margin-top:12px;">${list.map(k=>`<div class="pd-row" style="cursor:pointer;"><div class="pd-row-main" onclick="kOpen('${k.id}')"><div class="pd-row-title">${escapeHtml(k.name)}</div><div class="pd-row-sub">${k.walls.length} حيطة · ${k.units.length} وحدة${k.projectId ? ' · ' + escapeHtml(((state.projects||[]).find(p=>p.id===k.projectId)||{}).name||'') : ''}</div></div><button type="button" class="qe-row-del" onclick="kDelete('${k.id}')">✕</button></div>`).join('') || '<div class="no-hist">لسه مفيش مطابخ</div>'}</div>
      <div class="modal-actions" style="display:flex;gap:8px;"><button type="button" class="btn btn-ghost btn-full" onclick="openKitchenWorkshop()">⚙️ إعدادات الورشة والأسعار</button><button type="button" class="btn btn-ghost btn-full" onclick="closeModal('overlay-kitchen-designer');openKitchenPricing()">حساب سريع بالمتر</button></div>`;
    return;
  }
  const k = kCur();
  head.innerHTML = `<div style="display:flex;gap:8px;align-items:center;"><button type="button" class="btn btn-ghost btn-sm" onclick="kTab('list')">→</button>
    <input type="text" value="${escapeHtml(k.name)}" onchange="kSet('name',this.value.trim()||'مطبخ')" class="k-name"></div>
    <div class="k-tabs">${[['walls','الحيطان'],['units','الوحدات'],['calc','الحساب']].map(([t,l])=>`<button type="button" class="${kz.tab===t?'on':''}" onclick="kTab('${t}')">${l}</button>`).join('')}</div>`;
  if(kz.tab==='walls'){
    body.innerHTML = `<div class="field"><label>المشروع (اختياري)</label><select onchange="kSet('projectId',this.value)"><option value="">—</option>${v2Projects().map(p=>`<option value="${p.id}" ${k.projectId===p.id?'selected':''}>${escapeHtml(p.name)}</option>`).join('')}</select></div>
      <div class="dp-q">شكل المطبخ</div>
      <div class="dp-chips">${[['I','مستقيم'],['L','حرف L'],['U','حرف U'],['II','حيطتين قصاد بعض']].map(([l,n])=> dpChip(n, k.layout===l, `kLayout('${l}')`)).join('')}</div>
      ${kPlanSvg(k)}
      ${k.walls.map(w=>`<div class="k-wall"><div class="k-wall-h"><b>${escapeHtml(w.name)}</b><label>الطول <input type="number" inputmode="decimal" value="${w.length}" onchange="kWallLen('${w.id}',this.value)"> سم</label></div>
        ${w.openings.map(o=>`<div class="k-open"><span>${o.type==='door'?'🚪 باب':'🪟 شباك'}</span>
          <label>يبدأ من <input type="number" value="${o.from}" onchange="kOpenSet('${w.id}','${o.id}','from',this.value)"></label>
          <label>عرض <input type="number" value="${o.width}" onchange="kOpenSet('${w.id}','${o.id}','width',this.value)"></label>
          ${o.type==='window' ? `<label>من ارتفاع <input type="number" value="${o.bottom}" onchange="kOpenSet('${w.id}','${o.id}','bottom',this.value)"></label><label>لـ <input type="number" value="${o.top}" onchange="kOpenSet('${w.id}','${o.id}','top',this.value)"></label>` : ''}
          <button type="button" class="qe-row-del" onclick="kOpenDel('${w.id}','${o.id}')">✕</button></div>`).join('')}
        <div style="display:flex;gap:6px;"><button type="button" class="btn btn-ghost btn-sm" onclick="kAddOpening('${w.id}','window')">+ شباك</button><button type="button" class="btn btn-ghost btn-sm" onclick="kAddOpening('${w.id}','door')">+ باب</button></div></div>`).join('')}
      <button type="button" class="btn btn-primary btn-full" style="margin-top:10px;" onclick="kTab('units')">التالي: رص الوحدات</button>`;
    return;
  }
  if(kz.tab==='units'){
    const wall = k.walls.find(w=>w.id===kz.wall) || k.walls[0]; kz.wall = wall.id;
    const L = kLayoutWall(k, wall), u = kU();
    const over = Math.max(L.baseEnd, L.wallEnd) - wall.length;
    body.innerHTML = `<div class="dp-chips">${k.walls.map(w=> dpChip(`${w.name} (${w.length})`, w.id===wall.id, `kz.wall='${w.id}';kz.sel=null;kRender()`)).join('')}</div>
      <div class="k-elev">${kElevSvg(k, wall)}</div>
      <div class="hint" style="margin:4px 0 8px;">${over > 0 ? `<b style="color:var(--deep-rose)">⚠️ الوحدات أطول من الحيطة بـ ${r1(over)} سم</b>` : `السفلي فاضل له ${r1(wall.length - L.baseEnd)} سم · العلوي فاضل له ${r1(wall.length - L.wallEnd)} سم`}${wall.openings.some(o=> o.type==='window' && L.wallRow.some(x=>{ const p = L.pos[x.id]; return p.x < o.from + o.width && p.x + x.w > o.from; })) ? ' · <b style="color:var(--deep-rose)">⚠️ وحدة علوية قدام الشباك</b>' : ''}</div>
      ${u ? kUnitEditor(u) : '<div class="hint">دوس على أي وحدة في الرسمة عشان تعدّلها</div>'}
      <div class="dp-q">+ ضيف وحدة على ${escapeHtml(wall.name)}</div>
      ${['base','wall','tall'].map(row=>`<div class="k-lib-row"><span>${row==='base'?'سفلي':row==='wall'?'علوي':'طويل'}</span><div class="dp-chips">${Object.entries(KU).filter(([,t])=>t.row===row).map(([type,t])=>`<button type="button" class="dp-chip" onclick="kAddUnit('${type}')">${t.label}</button>`).join('')}</div></div>`).join('')}
      <button type="button" class="btn btn-primary btn-full" style="margin-top:10px;" onclick="kTab('calc')">احسب: كات ليست وإكسسوارات وتسعير</button>`;
    return;
  }
  if(kz.tab==='calc'){
    if(!k.units.length){ body.innerHTML = '<div class="no-hist">رص وحدات الأول</div>'; return; }
    const c = kCompute(k), S = kwS();
    body.innerHTML = `<div id="kc-card" class="wr-card"><div class="wr-top"><div><div class="wr-title">${escapeHtml(k.name)}</div><div class="wr-range">${c.units} وحدة · لوح ${S.board.W}×${S.board.L} · سلاح ${S.kerf} سم · ${S.system==='gola' ? 'نظام جولا' : 'بمقابض'}</div></div></div>
      <div class="wr-sec"><div class="wr-h">🧾 الكميات</div><table class="wr-t">${c.items.map(x=>`<tr><td>${escapeHtml(x[1])}</td><td class="v"><b>${x[2]}</b> ${x[3]}</td><td class="v">${x[4] ? v2Money(x[2]*x[4]) : ''}</td></tr>`).join('')}</table>
        <table class="wr-t wr-total"><tr><td><b>الخامات</b></td><td class="v"><b>${v2Money(c.materials)}</b></td></tr></table>
        <table class="wr-t"><tr><td>مصنعية (${kwP().labor}٪)</td><td class="v">${v2Money(c.labor)}</td></tr><tr><td>ربح (${kwP().profit}٪)</td><td class="v">${v2Money(c.profit)}</td></tr></table>
        <table class="wr-t wr-total"><tr><td><b>الإجمالي</b></td><td class="v"><b>${v2Money(c.total)}</b></td></tr></table></div>
      ${Object.entries(c.byMat).filter(([,l])=>l.length).map(([m,l])=>`<div class="wr-sec"><div class="wr-h">📋 كات ليست — ${KMAT[m]}${c.nests[m] ? ` · ${c.nests[m].sheets.length} لوح (استغلال ${c.nests[m].eff}٪)` : ''}</div>
        <table class="wr-t"><tr><td><b>القطعة</b></td><td class="v"><b>الطول×العرض</b></td><td class="v"><b>عدد</b></td><td class="v"><b>لزق</b></td></tr>
        ${l.map(p=>`<tr><td>${escapeHtml(p.name)} <small>${escapeHtml(p.units)}</small></td><td class="v">${p.L} × ${p.W}</td><td class="v">${p.qty}</td><td class="v">${p.thick.length ? '▮ ' + p.thick.length + ' جناب' : p.thin.length ? '▯ ' + p.thin.length : '—'}</td></tr>`).join('')}</table>
        ${c.nests[m] && c.nests[m].tooBig.length ? `<div class="step-warn">⚠️ قطع أكبر من اللوح: ${c.nests[m].tooBig.map(x=>x.name+' '+x.a+'×'+x.b).join('، ')}</div>` : ''}
        ${c.nests[m] ? c.nests[m].sheets.map((sh,i)=> kSheetSvg(sh, c.nests[m], i, c.nests[m].sheets.length)).join('') : ''}</div>`).join('')}
      <div class="wr-foot">▮ شريط تخين على الجناب المكتوب عددها · ▯ شريط رفيع على الحرف الأمامي · المقاسات بالسنتيمتر</div></div>
      <div class="modal-actions" style="display:flex;gap:8px;flex-wrap:wrap;"><button type="button" class="btn btn-gold btn-full" onclick="kPdf()">📄 PDF للورشة</button><button type="button" class="btn btn-ghost btn-full" onclick="openKitchenWorkshop()">⚙️ الورشة والأسعار</button></div>`;
  }
}
async function kPdf(){
  const card = document.getElementById('kc-card'); if(!card) return;
  showToast('جاري تجهيز الـ PDF...');
  const blob = await renderCardsToPdf([card.outerHTML]);
  const k = kCur();
  await shareBlob(blob, `كات-ليست-${(k.name||'مطبخ').replace(/\s+/g,'-')}.pdf`, 'application/pdf', 'كات ليست المطبخ', null);
}

/* ---------- إعدادات الورشة والأسعار ---------- */
const KW_FIELDS = [
  ['board.L','طول اللوح','سم'],['board.W','عرض اللوح','سم'],['carcassT','تخانة البدن','سم'],['frontT','تخانة الضلف','سم'],['backT','تخانة الظهر HDF','سم'],['drawerT','تخانة صناديق الأدراج','سم'],
  ['kerf','سلاح المنشار','سم'],['trim','تشذيب حرف اللوح','سم'],['legH','ارتفاع الرجل','سم'],['baseH','ارتفاع السفلي (بالرجل)','سم'],['baseD','عمق السفلي','سم'],['wallH','ارتفاع العلوي','سم'],['wallD','عمق العلوي','سم'],
  ['tallH','ارتفاع الطويل','سم'],['wallBottom','العلوي بيبدأ من ارتفاع','سم'],['gap','الفاصل بين الضلف','سم'],['railW','عرض مربط السقف','سم'],['edgeWaste','هالك الشريط','٪'],['screwsPerJoint','مسامير لكل وصلة',''],
  ['legsPerUnit','رجول لكل وحدة',''],['legsWide','رجول للوحدة العريضة',''],['wideFrom','الوحدة عريضة من','سم']
];
const KP_FIELDS = [['carcass','لوح البدن'],['front','لوح الضلف'],['drawer','لوح صناديق الأدراج'],['back','لوح HDF'],['edgeThin','متر شريط رفيع'],['edgeThick','متر شريط تخين'],['hinge','مفصلة'],['flap','مكبس قلاب'],['slide','جوز مجاري'],['leg','رجل'],['handle','مقبض'],['gola','متر جولا'],['pin','بنز رف'],['screw','مسمار'],['worktop','متر رخامة'],['plinth','متر وزرة'],['glass','م² زجاج'],['labor','مصنعية ٪'],['profit','ربح ٪']];
function openKitchenWorkshop(){
  const S = kwS(), P = kwP(), get = p=> p.split('.').reduce((o,k)=>o[k], S);
  document.getElementById('kw-body').innerHTML = `<div class="dp-q">النظام</div><div class="dp-chips">${dpChip('بمقابض', S.system==='handle', "kwSet('system','handle')")}${dpChip('جولا (من غير مقابض)', S.system==='gola', "kwSet('system','gola')")}</div>
    <div class="dp-q">الورشة</div><div class="kw-grid">${KW_FIELDS.map(([k,l,u])=>`<label>${l}<span><input type="number" inputmode="decimal" value="${get(k)}" onchange="kwSet('${k}',parseFloat(this.value))"> ${u}</span></label>`).join('')}</div>
    <div class="dp-q">الأسعار (ج.م)</div><div class="kw-grid">${KP_FIELDS.map(([k,l])=>`<label>${l}<span><input type="number" inputmode="decimal" value="${P[k]}" onchange="kpSet('${k}',parseFloat(this.value))"></span></label>`).join('')}</div>
    <div class="hint" style="margin-top:8px;">المفصلات: ٢ لحد ٩٠ سم، ٣ لحد ١٥٠، ٤ لحد ٢٠٠. المجاري بتتختار أكبر مقاس يدخل في عمق البدن.</div>`;
  document.getElementById('overlay-kitchen-workshop').classList.add('show');
}
function kwSet(path, v){ const S = kwS(); const parts = path.split('.'); let o = S; for(let i=0;i<parts.length-1;i++) o = o[parts[i]]; o[parts[parts.length-1]] = v; state.settings.kitchenWorkshop = S; saveState(); openKitchenWorkshop(); kRender(); }
function kpSet(k, v){ const P = kwP(); P[k] = isNaN(v) ? 0 : v; state.settings.kitchenPrices2 = P; saveState(); kRender(); }



/* ===== JS استوديو المطبخ ===== */


/* =====================================================================================
   🍳 استوديو المطبخ (DRAFT) — شاشة كاملة للكمبيوتر (وتشتغل على الموبايل):
   المكتبة والأوضة | المطبخ ٣D / الحيطة / من فوق | الوحدة، القطع، التقطيع، التكلفة.
   الـ ٣D بيتبني من نفس مقاسات القطع اللي في الكات ليست. كل الأبعاد بالسنتيمتر.
   ===================================================================================== */

/* ---------- رص القطع على الألواح: MaxRects (أحسن من الرص في صفوف) ---------- */
function kNestMaxRects(parts, opts){
  const S = kwS(), k = S.kerf, BL = S.board.L - 2*S.trim, BW = S.board.W - 2*S.trim;
  const rotate = !(opts && opts.grain);
  const items = [];
  parts.forEach(p=>{ for(let i=0;i<p.qty;i++) items.push({ ...p, a: Math.max(p.L,p.W), b: Math.min(p.L,p.W) }); });
  items.sort((x,y)=> (y.a*y.b) - (x.a*x.b) || y.a - x.a);
  const sheets = [], tooBig = [];
  const newSheet = ()=>({ free: [{ x:0, y:0, w: BL + k, h: BW + k }], items: [] });
  const fit = (sh, w, h)=>{ // best short side fit
    let best = null;
    for(const f of sh.free){
      if(w <= f.w && h <= f.h){ const ss = Math.min(f.w - w, f.h - h), ls = Math.max(f.w - w, f.h - h);
        if(!best || ss < best.ss || (ss===best.ss && ls < best.ls)) best = { x:f.x, y:f.y, ss, ls }; }
    }
    return best;
  };
  const place = (sh, r)=>{
    const out = [];
    for(const f of sh.free){
      if(r.x >= f.x + f.w || r.x + r.w <= f.x || r.y >= f.y + f.h || r.y + r.h <= f.y){ out.push(f); continue; }
      if(r.x > f.x) out.push({ x:f.x, y:f.y, w: r.x - f.x, h: f.h });
      if(r.x + r.w < f.x + f.w) out.push({ x: r.x + r.w, y: f.y, w: f.x + f.w - r.x - r.w, h: f.h });
      if(r.y > f.y) out.push({ x:f.x, y:f.y, w: f.w, h: r.y - f.y });
      if(r.y + r.h < f.y + f.h) out.push({ x:f.x, y: r.y + r.h, w: f.w, h: f.y + f.h - r.y - r.h });
    }
    sh.free = out.filter((a,i)=> !out.some((b,j)=> j!==i && a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h && (j < i || a.w!==b.w || a.h!==b.h || a.x!==b.x || a.y!==b.y)));
  };
  for(const it of items){
    const fitsA = it.a <= BL && it.b <= BW, fitsB = rotate && it.b <= BL && it.a <= BW;
    if(!fitsA && !fitsB){ tooBig.push(it); continue; }
    let done = false;
    for(const sh of [...sheets, null]){
      const s = sh || newSheet();
      const o1 = fitsA ? fit(s, it.a + k, it.b + k) : null;
      const o2 = fitsB ? fit(s, it.b + k, it.a + k) : null;
      const use = o1 && (!o2 || o1.ss <= o2.ss) ? { ...o1, w: it.a, h: it.b } : (o2 ? { ...o2, w: it.b, h: it.a } : null);
      if(!use) continue;
      if(!sh) sheets.push(s);
      s.items.push({ ...it, x: use.x, y: use.y, w: use.w, h: use.h });
      place(s, { x: use.x, y: use.y, w: use.w + k, h: use.h + k });
      done = true; break;
    }
    if(!done) tooBig.push(it);
  }
  const area = items.reduce((s,i)=> s + i.a*i.b, 0);
  const eff = sheets.length ? Math.round(area / (sheets.length * S.board.L * S.board.W) * 100) : 0;
  return { sheets, eff, tooBig, BL, BW };
}
kNest = function(parts){ return kNestMaxRects(parts, { grain: false }); };
// القطع تاخد أرقام (١، ٢، ٣…) لكل خامة — نفس الرقم في الجدول وفي رسمة التقطيع
{ const _kc = kCompute; kCompute = function(k){
  const c = _kc(k);
  Object.entries(c.byMat).forEach(([m, list])=>{
    list.forEach((p,i)=> p.no = i + 1);
    if(list.length){
      const grain = m==='front' && !!kwS().grainFront;
      c.nests[m] = kNestMaxRects(list, { grain });
    }
  });
  const S = kwS(), P = kwP();
  c.items.forEach(x=>{
    if(/^ألواح بدن/.test(x[1]) && c.nests.carcass) x[2] = c.nests.carcass.sheets.length;
    if(/^ألواح ضلف/.test(x[1]) && c.nests.front) x[2] = c.nests.front.sheets.length;
    if(/^ألواح صناديق/.test(x[1]) && c.nests.drawer) x[2] = c.nests.drawer.sheets.length;
    if(/^ألواح HDF/.test(x[1]) && c.nests.back) x[2] = c.nests.back.sheets.length;
  });
  c.materials = c.items.reduce((s,x)=> s + x[2]*x[4], 0);
  c.labor = c.materials * (P.labor||0)/100; c.profit = (c.materials + c.labor) * (P.profit||0)/100; c.total = c.materials + c.labor + c.profit;
  return c;
}; }

/* ---------- الحيطان في الفراغ (مشتركة بين الرسمة من فوق والـ ٣D) ---------- */
function kWallSegs(k){
  const segs = []; let x = 0, y = 0, dir = 0;
  const dirs = [[1,0],[0,1],[-1,0],[0,-1]];
  k.walls.forEach((w,i)=>{
    if(k.layout==='II' && i===1){ const a = segs[0]; const gap = Math.max(240, kwS().baseD*2 + 120);
      segs.push({ w, x1: a.x1 + w.length, y1: a.y1 + gap, dir:[-1,0] }); return; }
    const [dx,dy] = dirs[dir]; segs.push({ w, x1:x, y1:y, dir:[dx,dy] });
    x += dx*w.length; y += dy*w.length; dir = (dir+1)%4;
  });
  segs.forEach(s=>{ s.x2 = s.x1 + s.dir[0]*s.w.length; s.y2 = s.y1 + s.dir[1]*s.w.length; s.n = [-s.dir[1], s.dir[0]]; });
  return segs;
}
kPlanSvg = function(k){
  if(!k.walls.length) return '';
  const segs = kWallSegs(k);
  const xs = segs.flatMap(s=>[s.x1,s.x2, s.x1 + s.n[0]*80, s.x2 + s.n[0]*80]), ys = segs.flatMap(s=>[s.y1,s.y2, s.y1 + s.n[1]*80, s.y2 + s.n[1]*80]);
  const minX = Math.min(...xs)-40, minY = Math.min(...ys)-40, W = Math.max(...xs)-minX+40, H = Math.max(...ys)-minY+40;
  let svg = '';
  segs.forEach(s=>{
    const L = kLayoutWall(k, s.w), [nx,ny] = s.n, [dx,dy] = s.dir;
    [...L.base, ...L.wallRow].forEach(u=>{ const p = L.pos[u.id], dpt = kDims(u).D, isWall = KU[u.type].row==='wall';
      const ax = s.x1 + dx*p.x, ay = s.y1 + dy*p.x, bx = ax + dx*u.w, by = ay + dy*u.w;
      const poly = [[ax,ay],[bx,by],[bx+nx*dpt,by+ny*dpt],[ax+nx*dpt,ay+ny*dpt]].map(q=>q.join(',')).join(' ');
      svg += `<polygon points="${poly}" fill="${u.id===kz.sel ? '#F3D9C4' : isWall ? 'none' : (KU[u.type].row==='tall' ? '#E7D9DD' : '#F8EEF0')}" stroke="#C2547A" stroke-width="${isWall ? 1 : 1.4}" ${isWall ? 'stroke-dasharray="6 4"' : ''} onclick="kSelect('${u.id}')" style="cursor:pointer"/>`; });
    svg += `<line x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}" stroke="#2E2A2C" stroke-width="8" stroke-linecap="square"/>`;
    s.w.openings.forEach(o=>{ const ax = s.x1 + dx*o.from, ay = s.y1 + dy*o.from; svg += `<line x1="${ax}" y1="${ay}" x2="${ax+dx*o.width}" y2="${ay+dy*o.width}" stroke="${o.type==='door' ? '#D59663' : '#7FB3D5'}" stroke-width="8"/>`; });
    svg += `<text x="${(s.x1+s.x2)/2 - nx*24}" y="${(s.y1+s.y2)/2 - ny*24 + 7}" font-size="22" text-anchor="middle" fill="#6B6467">${escapeHtml(s.w.name)} · ${s.w.length}</text>`;
  });
  return `<svg viewBox="${minX} ${minY} ${W} ${H}" class="k-svg">${svg}</svg>`;
};

/* ---------- ألوان الخامات ---------- */
const KS_FRONTS = [['أبيض','#F4F2EE'],['كريمي','#EDE3D3'],['خشب فاتح','#C9A37A'],['خشب غامق','#6E4B35'],['رمادي','#8C8C8A'],['زيتي','#5E6B57'],['كحلي','#2F3A4C'],['أسود مطفي','#2E2A2C'],['روز','#C2547A']];
const KS_TOPS = [['رخام أبيض','#EEEAE4'],['رخام بيج','#D9CBB5'],['جرانيت أسود','#2B2A2A'],['رمادي','#9A9A98'],['خشب','#B08A62']];
function ksLook(k){ k.look = Object.assign({ front:'#F4F2EE', carcass:'#ECE7E0', top:'#EEEAE4', handle:'#2E2A2C' }, k.look || {}); return k.look; }

/* ---------- الـ ٣D ---------- */
let ks = { open:false, view:'3d', left:'lib', right:'unit', doorsOpen:false, three:null, loading:null };
function ksLoadThree(){
  if(window.THREE) return Promise.resolve();
  if(ks.loading) return ks.loading;
  const load = src=> new Promise((res, rej)=>{ const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  ks.loading = load('vendor/three.min.js').catch(()=> load('https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'));
  return ks.loading;
}
function ks3dInit(){
  const host = document.getElementById('ks-canvas');
  if(ks.three || !window.THREE || !host) return;
  const T = THREE;
  const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setClearColor(0xF5F1EC, 1);
  host.appendChild(renderer.domElement);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(40, 1, 5, 20000);
  scene.add(new T.HemisphereLight(0xffffff, 0xE7D9DD, 0.75));
  const sun = new T.DirectionalLight(0xffffff, 0.55); sun.position.set(300, 600, 500); scene.add(sun);
  const fill = new T.DirectionalLight(0xffffff, 0.25); fill.position.set(-400, 300, -200); scene.add(fill);
  const root = new T.Group(); scene.add(root);
  const orbit = { theta: -0.6, phi: 1.05, r: 900, target: new T.Vector3(150, 90, 100) };
  ks.three = { renderer, scene, camera, root, orbit, pickables: [] };
  const el = renderer.domElement; el.style.touchAction = 'none';
  let drag = null; const pts = new Map();
  el.addEventListener('pointerdown', e=>{ el.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x:e.clientX, y:e.clientY });
    drag = { x:e.clientX, y:e.clientY, moved:false, pan: e.button===2 || e.shiftKey || pts.size===2, d0: pts.size===2 ? ksPinch(pts) : 0 }; });
  el.addEventListener('pointermove', e=>{
    if(!drag || !pts.has(e.pointerId)) return; pts.set(e.pointerId, { x:e.clientX, y:e.clientY });
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if(Math.abs(dx)+Math.abs(dy) > 3) drag.moved = true;
    if(pts.size===2){ const d = ksPinch(pts); if(drag.d0){ orbit.r = Math.max(150, Math.min(4000, orbit.r * drag.d0 / d)); } drag.d0 = d; }
    else if(drag.pan){ const s = orbit.r / 900; const right = new T.Vector3().setFromMatrixColumn(camera.matrix, 0), up = new T.Vector3(0,1,0);
      orbit.target.addScaledVector(right, -dx*s).addScaledVector(up, dy*s); }
    else { orbit.theta -= dx*0.008; orbit.phi = Math.max(0.15, Math.min(1.5, orbit.phi - dy*0.008)); }
    drag.x = e.clientX; drag.y = e.clientY; ks3dRender();
  });
  const end = e=>{ pts.delete(e.pointerId); if(drag && !drag.moved && e.type==='pointerup') ks3dPick(e); if(!pts.size) drag = null; };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('wheel', e=>{ e.preventDefault(); orbit.r = Math.max(150, Math.min(4000, orbit.r * (e.deltaY > 0 ? 1.1 : 0.9))); ks3dRender(); }, { passive:false });
  el.addEventListener('contextmenu', e=> e.preventDefault());
  el.addEventListener('dblclick', ()=>{ ks.doorsOpen = !ks.doorsOpen; ks3dBuild(); });
  new ResizeObserver(()=> ks3dRender()).observe(host);
}
function ksPinch(pts){ const [a,b] = [...pts.values()]; return Math.hypot(a.x-b.x, a.y-b.y) || 1; }
function ks3dRender(){
  const t = ks.three; if(!t) return; const host = document.getElementById('ks-canvas'); if(!host || !host.clientWidth) return;
  const w = host.clientWidth, h = host.clientHeight;
  t.renderer.setSize(w, h, false); t.renderer.domElement.style.width = w + 'px'; t.renderer.domElement.style.height = h + 'px';
  t.camera.aspect = w / h; t.camera.updateProjectionMatrix();
  const o = t.orbit;
  t.camera.position.set(o.target.x + o.r*Math.sin(o.phi)*Math.sin(o.theta), o.target.y + o.r*Math.cos(o.phi), o.target.z + o.r*Math.sin(o.phi)*Math.cos(o.theta));
  t.camera.lookAt(o.target);
  t.renderer.render(t.scene, t.camera);
}
function ks3dPick(e){
  const t = ks.three; const r = t.renderer.domElement.getBoundingClientRect();
  const v = new THREE.Vector2(((e.clientX - r.left)/r.width)*2 - 1, -((e.clientY - r.top)/r.height)*2 + 1);
  const ray = new THREE.Raycaster(); ray.setFromCamera(v, t.camera);
  const hit = ray.intersectObjects(t.pickables, false)[0];
  if(hit){ let o = hit.object; while(o && !o.userData.unitId) o = o.parent; if(o){ const u = kCur().units.find(x=>x.id===o.userData.unitId); if(u){ kz.wall = u.wallId; kz.sel = u.id; ks.right = 'unit'; ksRender(); } } }
}
function ks3dBuild(fit){
  const t = ks.three, k = kCur(); if(!t || !k) return;
  const T = THREE, S = kwS(), look = ksLook(k);
  while(t.root.children.length){ const c = t.root.children.pop(); c.traverse(o=>{ if(o.geometry) o.geometry.dispose(); }); }
  t.pickables = [];
  const mats = {};
  const mat = (color, opts)=>{ const key = color + JSON.stringify(opts||{}); return mats[key] = mats[key] || new T.MeshStandardMaterial(Object.assign({ color, roughness: 0.75, metalness: 0.02, side: T.DoubleSide }, opts||{})); };
  const lineMat = new T.LineBasicMaterial({ color: 0x5c4a48, transparent: true, opacity: 0.35 });
  const box = (parent, w, h, d, x, y, z, color, opts, noEdge)=>{
    const g = new T.BoxGeometry(Math.max(0.1,w), Math.max(0.1,h), Math.max(0.1,d));
    const m = new T.Mesh(g, mat(color, opts)); m.position.set(x, y, z); parent.add(m);
    if(!noEdge) { const l = new T.LineSegments(new T.EdgesGeometry(g), lineMat); m.add(l); }
    return m;
  };
  const segs = kWallSegs(k);
  let bb = { minX: 1e9, maxX: -1e9, minZ: 1e9, maxZ: -1e9 };
  // الأرضية
  segs.forEach(s=>{ [[s.x1,s.y1],[s.x2,s.y2]].forEach(([x,z])=>{ bb.minX = Math.min(bb.minX,x); bb.maxX = Math.max(bb.maxX,x); bb.minZ = Math.min(bb.minZ,z); bb.maxZ = Math.max(bb.maxZ,z); }); });
  const floorW = (bb.maxX - bb.minX) + 400, floorD = (bb.maxZ - bb.minZ) + 400;
  const floor = new T.Mesh(new T.PlaneGeometry(floorW, floorD), mat('#E4DDD3')); floor.rotation.x = -Math.PI/2; floor.position.set((bb.minX+bb.maxX)/2, 0, (bb.minZ+bb.maxZ)/2); t.root.add(floor);
  const grid = new T.GridHelper(Math.max(floorW, floorD), Math.round(Math.max(floorW, floorD)/50), 0xD6CCC0, 0xDDD5CB); grid.position.copy(floor.position); grid.position.y = 0.1; t.root.add(grid);
  segs.forEach(s=>{
    const g = new T.Group();
    const X = new T.Vector3(s.dir[0], 0, s.dir[1]), Y = new T.Vector3(0,1,0), Z = new T.Vector3(s.n[0], 0, s.n[1]);
    g.matrixAutoUpdate = false; g.matrix.makeBasis(X, Y, Z); g.matrix.setPosition(s.x1, 0, s.y1);
    t.root.add(g);
    const wl = s.w.length;
    // الحيطة (شفافة شوية عشان تشوف من وراها)
    box(g, wl, 270, 8, wl/2, 135, -4 - S.backT, '#F7F3EE', { transparent:true, opacity:0.55 }, true);
    s.w.openings.forEach(o=>{
      const b = o.type==='door' ? 0 : (o.bottom||100), tp = o.type==='door' ? 210 : (o.top||200);
      box(g, o.width, tp - b, 1, o.from + o.width/2, (b + tp)/2, -S.backT + 0.6, o.type==='door' ? '#E8D5BE' : '#BFD9EA', { transparent:true, opacity:0.85 }, false);
    });
    const L = kLayoutWall(k, s.w);
    [...L.base, ...L.wallRow].forEach(u=> ks3dUnit(g, u, L.pos[u.id].x, box, look, S));
    // الرخامة فوق السفلي
    L.base.filter(u=> KU[u.type].row==='base').forEach(u=>{ const d = kDims(u); box(g, u.w, 3, d.D + 2, L.pos[u.id].x + u.w/2, d.H + 1.5, (d.D + 2)/2, look.top, { roughness: 0.35 }); });
  });
  if(fit){ const o = t.orbit; o.target.set((bb.minX+bb.maxX)/2, 100, (bb.minZ+bb.maxZ)/2 + 40); o.r = Math.max(500, Math.max(bb.maxX-bb.minX, bb.maxZ-bb.minZ) * 1.9); }
  ks3dRender();
}
function ks3dUnit(g, u, x0, box, look, S){
  const T = THREE, d = kDims(u), t = S.carcassT, gap = S.gap, ft = S.frontT;
  const ug = new T.Group(); ug.userData.unitId = u.id; g.add(ug);
  const sel = u.id===kz.sel;
  const y0 = (KU[u.type].row==='wall' ? S.wallBottom : 0) + d.legs, W = u.w, Hc = d.Hc, Dc = d.Dc;
  const cc = sel ? '#F3D9C4' : look.carcass;
  const pick = m=>{ m.userData.unitId = u.id; ks.three.pickables.push(m); return m; };
  if(u.type==='filler'){ pick(box(ug, W, Hc, ft, x0 + W/2, y0 + Hc/2, Dc + ft/2, look.front)); return; }
  // البدن
  pick(box(ug, t, Hc, Dc, x0 + t/2, y0 + Hc/2, Dc/2, cc));
  pick(box(ug, t, Hc, Dc, x0 + W - t/2, y0 + Hc/2, Dc/2, cc));
  pick(box(ug, W - 2*t, t, Dc, x0 + W/2, y0 + t/2, Dc/2, cc));
  const rails = KU[u.type].row==='base';
  if(rails){ pick(box(ug, W - 2*t, t, S.railW, x0 + W/2, y0 + Hc - t/2, Dc - S.railW/2, cc)); pick(box(ug, W - 2*t, t, S.railW, x0 + W/2, y0 + Hc - t/2, S.railW/2, cc)); }
  else pick(box(ug, W - 2*t, t, Dc, x0 + W/2, y0 + Hc - t/2, Dc/2, cc));
  pick(box(ug, W, Hc, S.backT, x0 + W/2, y0 + Hc/2, -S.backT/2, '#D9D2C8'));
  const sh = u.shelves || 0;
  for(let i=1;i<=sh;i++) box(ug, W - 2*t - 0.2, t, Dc - 2, x0 + W/2, y0 + Hc*i/(sh+1), (Dc-2)/2, cc);
  // الرجول
  if(d.legs){ [[4,4],[W-4,4],[4,Dc-6],[W-4,Dc-6]].forEach(([lx,lz])=>{ const c = new T.Mesh(new T.CylinderGeometry(1.6,1.6,d.legs,10), new T.MeshStandardMaterial({ color:0x2E2A2C })); c.position.set(x0 + lx, d.legs/2, lz); ug.add(c); }); }
  // الوشوش
  const open = ks.doorsOpen;
  const handle = (parent, x, y, z, vertical)=>{ if(S.system!=='handle') return; box(parent, vertical ? 1.2 : 12, vertical ? 12 : 1.2, 2, x, y, z, look.handle, { metalness: 0.6, roughness: 0.3 }, true); };
  const fz = Dc + ft/2;
  const door = (dx, dy, dw, dh, hingeLeft, glass)=>{
    const hy = KU[u.type].row==='wall' ? 8 : dh - 8;
    const pivot = new T.Group(); pivot.position.set(hingeLeft ? dx : dx + dw, dy, Dc + ft); ug.add(pivot);
    if(open) pivot.rotation.y = hingeLeft ? -1.6 : 1.6;
    const m = pick(box(pivot, dw, dh, ft, hingeLeft ? dw/2 : -dw/2, dh/2, -ft/2, glass ? '#CFE3EE' : look.front, glass ? { transparent:true, opacity:0.55 } : null));
    handle(pivot, hingeLeft ? dw - 4 : -dw + 4, hy, 1.2, true);
    return m;
  };
  const doors = (n, yb, h, xs, w, glass)=>{ n = Math.max(1, n|0); const dw = (w - gap*n)/n; for(let i=0;i<n;i++) door(xs + gap/2 + i*(dw+gap), yb, dw, h, n===1 ? true : i < n/2, glass); };
  const drawer = (yb, h)=>{
    const out = open ? Dc*0.6 : 0, grp = new T.Group(); grp.position.z = out; ug.add(grp);
    pick(box(grp, W - gap, h - gap, ft, x0 + W/2, yb + h/2, fz, look.front));
    handle(grp, x0 + W/2, yb + h - 5, Dc + ft + 1.2, false);
    if(open){ const bh = Math.max(8, h - 6), bw = W - 2*t - 2*S.slideClear;
      box(grp, bw, bh, 1.6, x0 + W/2, yb + bh/2 + 2, Dc - 2, cc); box(grp, 1.6, bh, Dc - 6, x0 + t + S.slideClear, yb + bh/2 + 2, Dc/2, cc); box(grp, 1.6, bh, Dc - 6, x0 + W - t - S.slideClear, yb + bh/2 + 2, Dc/2, cc); box(grp, bw, 0.4, Dc - 6, x0 + W/2, yb + 2, Dc/2, '#D9D2C8'); }
  };
  const topGap = S.system==='gola' ? S.golaGap : 0;
  const yTop = y0 + Hc - topGap;
  switch(u.type){
    case 'base-doors': case 'sink': doors(u.doors||2, y0 + gap/2, Hc - gap - topGap, x0, W); break;
    case 'base-drawers': { let yy = yTop; kDrawerHeights(u, Hc - topGap).forEach(h=>{ yy -= h; drawer(yy, h); }); break; }
    case 'base-combo': { const dh = u.drawerH || 20; drawer(yTop - dh, dh); doors(u.doors||2, y0 + gap/2, Hc - dh - gap - topGap, x0, W); break; }
    case 'corner': { const bl = Math.min(u.blind||50, W - 20); box(ug, bl, Hc - gap - topGap, ft, x0 + bl/2, y0 + (Hc - topGap)/2, fz, look.front); doors(u.doors||1, y0 + gap/2, Hc - gap - topGap, x0 + bl, W - bl); break; }
    case 'wall-doors': doors(u.doors||2, y0 + gap/2, Hc - gap, x0, W, !!u.glass); break;
    case 'wall-flap': { const pivot = new T.Group(); pivot.position.set(x0, y0 + Hc, Dc + ft); ug.add(pivot); if(open) pivot.rotation.x = -1.3;
      pick(box(pivot, W - gap, Hc - gap, ft, W/2, -(Hc - gap)/2, -ft/2, look.front)); handle(pivot, W/2, -(Hc - 8), 1.2, false); break; }
    case 'open': break;
    case 'tall-pantry': { const lower = (Hc - gap)*0.6; doors(u.doors||2, y0 + gap/2, lower - gap, x0, W); doors(u.doors||2, y0 + lower + gap/2, Hc - lower - gap, x0, W); break; }
    case 'tall-oven': { const n = u.drawers || 2; let yy = y0; for(let i=0;i<n;i++){ drawer(yy, 18); yy += 18; }
      box(ug, W - 2*t, u.ovenH || 60, 4, x0 + W/2, yy + (u.ovenH||60)/2, Dc - 2, '#1F1D1E', { metalness: 0.4, roughness: 0.25 });
      const up = y0 + Hc - (yy + (u.ovenH||60)) ; if(up > 15) doors(1, yy + (u.ovenH||60) + gap/2, up - gap, x0, W); break; }
  }
  if(u.type==='sink'){ box(ug, Math.min(60, W - 20), 0.6, 40, x0 + W/2, d.H + 3.4, (d.D)/2, '#B8BDC2', { metalness: 0.7, roughness: 0.25 }, false); }
}

/* ---------- الشاشة ---------- */
function ksThumb(type){
  const t = KU[type], tall = t.row==='tall', wall = t.row==='wall';
  const W = 60, H = tall ? 110 : wall ? 45 : 60;
  let s = `<rect x="2" y="2" width="${W}" height="${H}" rx="2" fill="#F8EEF0" stroke="#C2547A" stroke-width="2"/>`;
  const v = x=> s += `<line x1="${x}" y1="4" x2="${x}" y2="${H}" stroke="#C2547A" stroke-width="1.5"/>`;
  const hz = y=> s += `<line x1="2" y1="${y}" x2="${W+2}" y2="${y}" stroke="#C2547A" stroke-width="1.5"/>`;
  const knob = (x,y)=> s += `<line x1="${x-5}" y1="${y}" x2="${x+5}" y2="${y}" stroke="#2E2A2C" stroke-width="2.5" stroke-linecap="round"/>`;
  switch(type){
    case 'base-doors': v(32); break;
    case 'sink': v(32); s += `<rect x="12" y="-4" width="40" height="5" fill="#B8BDC2"/>`; break;
    case 'base-drawers': hz(17); hz(32); hz(47); [10,25,40,55].forEach(y=>knob(32,y)); break;
    case 'base-combo': hz(17); v(32); knob(32,10); break;
    case 'corner': s += `<rect x="2" y="2" width="26" height="${H}" fill="#E7D9DD"/>`; break;
    case 'wall-doors': v(32); s += `<rect x="8" y="8" width="18" height="${H-12}" fill="#CFE3EE"/>`; break;
    case 'wall-flap': knob(32, H-6); break;
    case 'open': hz(17); hz(32); s = s.replace('fill="#F8EEF0"','fill="#fff"'); break;
    case 'tall-pantry': hz(66); v(32); break;
    case 'tall-oven': hz(30); s += `<rect x="6" y="34" width="52" height="40" fill="#2E2A2C"/>`; hz(78); hz(94); break;
    case 'filler': s = `<rect x="26" y="2" width="12" height="${H}" fill="#F8EEF0" stroke="#C2547A" stroke-width="2"/>`; break;
  }
  return `<svg viewBox="-2 -6 68 ${H+12}" class="ks-thumb">${s}</svg>`;
}
function ksPartThumb(p){
  const r = p.W / p.L, w = 54, h = Math.max(6, Math.round(54 * r));
  const thick = p.thick.length, thin = p.thin.length;
  return `<svg viewBox="-3 -3 ${w+6} ${h+6}" width="${w+6}" height="${h+6}"><rect x="0" y="0" width="${w}" height="${h}" fill="#fff" stroke="#9C8F90" stroke-width="1"/>
    ${thick ? `<rect x="0" y="0" width="${w}" height="${h}" fill="none" stroke="#D59663" stroke-width="3"/>` : thin ? `<line x1="0" y1="${h}" x2="${w}" y2="${h}" stroke="#D59663" stroke-width="3"/>` : ''}</svg>`;
}
function openKitchenStudio(id){
  kz.id = id || kz.id; const k = kCur(); if(!k) return;
  kz.wall = kz.wall && k.walls.some(w=>w.id===kz.wall) ? kz.wall : (k.walls[0]||{}).id; kz.sel = null;
  ks.open = true; ks.view = k.units.length ? '3d' : 'plan'; ks.left = k.units.length ? 'lib' : 'room'; ks.right = 'unit';
  closeModal('overlay-kitchen-designer');
  document.getElementById('kstudio').hidden = false; document.body.classList.add('ks-on');
  ksRender();
  ksLoadThree().then(()=>{ ks3dInit(); ks3dBuild(true); }).catch(()=>{ const c = document.getElementById('ks-canvas'); if(c) c.innerHTML = '<div class="ks-msg">الـ ٣D محتاج الإنترنت أول مرة على المتصفح — جرّب "الحيطة" أو "من فوق"</div>'; });
}
function closeKitchenStudio(){ ks.open = false; document.getElementById('kstudio').hidden = true; document.body.classList.remove('ks-on'); openKitchenDesigner(); }
kOpen = function(id){ openKitchenStudio(id); };
{ const _kn = kNew; kNew = function(){ _kn(); openKitchenStudio(kz.id); }; }
{ const _kr = kRender; kRender = function(){ if(ks.open) ksRender(); else _kr(); }; }
{ const _hb2 = window.ibtkarHandleBack; window.ibtkarHandleBack = function(){ if(ks.open){ closeKitchenStudio(); return true; } return _hb2 ? _hb2() : false; }; }
function ksSetView(v){ ks.view = v; ksRender(); if(v==='3d') ks3dBuild(); }
function ksSetLeft(v){ ks.left = v; ksRender(); }
function ksSetRight(v){ ks.right = v; ksRender(); }
function ksToggleDoors(){ ks.doorsOpen = !ks.doorsOpen; ksRender(); ks3dBuild(); }
function ksSetLook(key, color){ const k = kCur(); ksLook(k)[key] = color; kSave(); ksRender(); ks3dBuild(); }
async function ksSnapshot(){
  if(ks.view!=='3d' || !ks.three){ showToast('افتح منظر الـ ٣D الأول'); return; }
  const sel = kz.sel; kz.sel = null; ks3dBuild(); ks3dRender();
  const url = ks.three.renderer.domElement.toDataURL('image/jpeg', 0.92);
  kz.sel = sel; ks3dBuild();
  const blob = await (await fetch(url)).blob();
  await shareBlob(blob, `مطبخ-${(kCur().name||'').replace(/\s+/g,'-')}.jpg`, 'image/jpeg', kCur().name || 'مطبخ', null);
}
function ksRender(){
  const k = kCur(), root = document.getElementById('kstudio'); if(!k || !root) return;
  const wall = k.walls.find(w=>w.id===kz.wall) || k.walls[0]; if(wall) kz.wall = wall.id;
  const L = wall ? kLayoutWall(k, wall) : null, u = kU(), look = ksLook(k);
  document.getElementById('ks-name').value = k.name;
  document.querySelectorAll('#ks-views button').forEach(b=> b.classList.toggle('on', b.dataset.v===ks.view));
  document.getElementById('ks-doors').classList.toggle('on', ks.doorsOpen);
  // الجنب الأول: المكتبة / الأوضة / الألوان
  const left = document.getElementById('ks-left');
  const wallChips = `<div class="dp-chips">${k.walls.map(w=> dpChip(`${w.name} (${w.length})`, w.id===kz.wall, `kz.wall='${w.id}';kz.sel=null;ksRender()`)).join('')}</div>`;
  const tabs = `<div class="ks-tabs">${[['lib','المكتبة'],['room','الأوضة'],['look','الألوان']].map(([v,l])=>`<button type="button" class="${ks.left===v?'on':''}" onclick="ksSetLeft('${v}')">${l}</button>`).join('')}</div>`;
  let lb = '';
  if(ks.left==='lib'){
    const over = L ? Math.max(L.baseEnd, L.wallEnd) - wall.length : 0;
    lb = `<div class="ks-cap">بتضيف على</div>${wallChips}
      <div class="ks-fit ${over > 0 ? 'bad' : ''}">${over > 0 ? `⚠️ الوحدات أطول من الحيطة بـ ${r1(over)} سم` : L ? `فاضل: سفلي ${r1(wall.length - L.baseEnd)} · علوي ${r1(wall.length - L.wallEnd)} سم` : ''}</div>
      ${['base','wall','tall'].map(row=>`<div class="ks-cap">${row==='base'?'وحدات سفلية':row==='wall'?'وحدات علوية':'وحدات طويلة'}</div>
        <div class="ks-lib">${Object.entries(KU).filter(([,t])=>t.row===row).map(([type,t])=>`<button type="button" onclick="kAddUnit('${type}')" title="${t.label}">${ksThumb(type)}<span>${t.label}</span></button>`).join('')}</div>`).join('')}`;
  } else if(ks.left==='room'){
    lb = `<div class="field"><label>المشروع</label><select onchange="kSet('projectId',this.value)"><option value="">—</option>${v2Projects().map(p=>`<option value="${p.id}" ${k.projectId===p.id?'selected':''}>${escapeHtml(p.name)}</option>`).join('')}</select></div>
      <div class="ks-cap">شكل المطبخ</div>
      <div class="dp-chips">${[['I','مستقيم'],['L','حرف L'],['U','حرف U'],['II','حيطتين قصاد بعض']].map(([l,n])=> dpChip(n, k.layout===l, `kLayout('${l}')`)).join('')}</div>
      ${k.walls.map(w=>`<div class="k-wall"><div class="k-wall-h"><b>${escapeHtml(w.name)}</b><label>الطول <input type="number" inputmode="decimal" value="${w.length}" onchange="kWallLen('${w.id}',this.value)"> سم</label></div>
        ${w.openings.map(o=>`<div class="k-open"><span>${o.type==='door'?'🚪 باب':'🪟 شباك'}</span>
          <label>من <input type="number" value="${o.from}" onchange="kOpenSet('${w.id}','${o.id}','from',this.value)"></label>
          <label>عرض <input type="number" value="${o.width}" onchange="kOpenSet('${w.id}','${o.id}','width',this.value)"></label>
          ${o.type==='window' ? `<label>ارتفاع من <input type="number" value="${o.bottom}" onchange="kOpenSet('${w.id}','${o.id}','bottom',this.value)"></label><label>لـ <input type="number" value="${o.top}" onchange="kOpenSet('${w.id}','${o.id}','top',this.value)"></label>` : ''}
          <button type="button" class="qe-row-del" onclick="kOpenDel('${w.id}','${o.id}')">✕</button></div>`).join('')}
        <div style="display:flex;gap:6px;"><button type="button" class="btn btn-ghost btn-sm" onclick="kAddOpening('${w.id}','window')">+ شباك</button><button type="button" class="btn btn-ghost btn-sm" onclick="kAddOpening('${w.id}','door')">+ باب</button></div></div>`).join('')}`;
  } else {
    const sw = (key, list)=> `<div class="ks-sw">${list.map(([n,c])=>`<button type="button" class="${look[key]===c?'on':''}" style="background:${c}" title="${n}" onclick="ksSetLook('${key}','${c}')"></button>`).join('')}</div>`;
    lb = `<div class="ks-cap">الضلف والوشوش</div>${sw('front', KS_FRONTS)}<div class="ks-cap">البدن</div>${sw('carcass', [['أبيض','#ECE7E0'],['رمادي فاتح','#D5D2CD'],['خشب فاتح','#C9A37A'],['أسود','#2E2A2C']])}
      <div class="ks-cap">الرخامة</div>${sw('top', KS_TOPS)}<div class="ks-cap">المقابض</div>${sw('handle', [['أسود','#2E2A2C'],['ستانلس','#B8BDC2'],['دهبي','#C8A15A']])}
      <div class="hint" style="margin-top:8px;">الألوان للعرض على العميل بس — مش بتغيّر الحساب.</div>`;
  }
  left.innerHTML = tabs + `<div class="ks-pane">${lb}</div>`;
  // النص: المنظر
  const view = document.getElementById('ks-view-svg'), canvas = document.getElementById('ks-canvas');
  canvas.style.display = ks.view==='3d' ? '' : 'none';
  view.style.display = ks.view==='3d' ? 'none' : '';
  if(ks.view==='wall' && wall) view.innerHTML = `${wallChips}<div class="ks-elev">${kElevSvg(k, wall)}</div>`;
  if(ks.view==='plan') view.innerHTML = kPlanSvg(k);
  document.getElementById('ks-hint').textContent = ks.view==='3d' ? 'اسحب عشان تلف · عجلة الماوس للتقريب · Shift أو كليك يمين للتحريك · دبل كليك يفتح الضلف · كليك على وحدة يختارها' : 'دوس على أي وحدة عشان تعدّلها';
  // الجنب التاني
  const right = document.getElementById('ks-right');
  const rtabs = `<div class="ks-tabs">${[['unit','الوحدة'],['parts','القطع'],['sheets','التقطيع'],['cost','الكميات والتكلفة']].map(([v,l])=>`<button type="button" class="${ks.right===v?'on':''}" onclick="ksSetRight('${v}')">${l}</button>`).join('')}</div>`;
  let rb = '';
  const c = k.units.length && ks.right!=='unit' ? kCompute(k) : null;
  if(ks.right==='unit') rb = u ? kUnitEditor(u) : `<div class="ks-empty">${k.units.length ? 'اختار وحدة من الرسمة أو الـ ٣D' : 'ابدأ بالأوضة، وبعدين ضيف وحدات من المكتبة'}</div>`;
  else if(!c) rb = '<div class="ks-empty">لسه مفيش وحدات</div>';
  else if(ks.right==='parts'){
    rb = Object.entries(c.byMat).filter(([,l])=>l.length).map(([m,l])=>`<div class="ks-cap">${KMAT[m]} · ${l.reduce((s,p)=>s+p.qty,0)} قطعة</div>
      ${l.map(p=>`<div class="ks-part"><span class="ks-no">${p.no}</span>${ksPartThumb(p)}<div><b>${escapeHtml(p.name)}</b> × ${p.qty}<br><span class="ks-dim">${p.L} × ${p.W} سم</span> <small>${escapeHtml(p.units)}</small><br><small>${p.thick.length ? 'لزق تخين ' + p.thick.length + ' جناب' : p.thin.length ? 'لزق رفيع حرف واحد' : 'من غير لزق'}</small></div></div>`).join('')}`).join('');
  } else if(ks.right==='sheets'){
    rb = Object.entries(c.nests).map(([m,n])=>`<div class="ks-cap">${KMAT[m]} · ${n.sheets.length} لوح · استغلال ${n.eff}٪</div>
      ${n.tooBig.length ? `<div class="step-warn">⚠️ أكبر من اللوح: ${n.tooBig.map(x=>x.name+' '+x.a+'×'+x.b).join('، ')}</div>` : ''}
      ${n.sheets.map((sh,i)=>`<div class="ks-sheet" onclick="ksBigSheet('${m}',${i})">${ksSheetSvg(sh, i, n.sheets.length, false)}</div>`).join('')}`).join('');
  } else if(ks.right==='cost'){
    const P = kwP();
    rb = `<table class="wr-t">${c.items.map(x=>`<tr><td>${escapeHtml(x[1])}</td><td class="v"><b>${x[2]}</b> ${x[3]}</td><td class="v">${x[4] ? v2Money(x[2]*x[4]) : ''}</td></tr>`).join('')}</table>
      <table class="wr-t wr-total"><tr><td><b>الخامات</b></td><td class="v"><b>${v2Money(c.materials)}</b></td></tr></table>
      <table class="wr-t"><tr><td>مصنعية (${P.labor}٪)</td><td class="v">${v2Money(c.labor)}</td></tr><tr><td>ربح (${P.profit}٪)</td><td class="v">${v2Money(c.profit)}</td></tr></table>
      <table class="wr-t wr-total"><tr><td><b>الإجمالي</b></td><td class="v"><b>${v2Money(c.total)}</b></td></tr></table>
      <div class="hint" style="margin-top:6px;">الأسعار من ⚙️ الورشة والأسعار — اتأكد إنها أسعاركم.</div>`;
  }
  right.innerHTML = rtabs + `<div class="ks-pane">${rb}</div>`;
  if(ks.view==='3d') ks3dBuild();
}
function ksSheetSvg(sh, i, total, big){
  const S = kwS();
  let svg = `<rect x="0" y="0" width="${S.board.L}" height="${S.board.W}" fill="#F5F1EC" stroke="#2E2A2C" stroke-width="${big ? .6 : 1}"/>`;
  sh.items.forEach(it=>{ const x = it.x + S.trim, y = it.y + S.trim, fs = Math.min(big ? 6 : 9, it.h/2.6, it.w/3);
    svg += `<rect x="${x}" y="${y}" width="${it.w}" height="${it.h}" fill="#fff" stroke="#C2547A" stroke-width=".6"/>`;
    if(it.w > 8 && it.h > 5) svg += `<text x="${x+it.w/2}" y="${y+it.h/2 + fs*0.35}" font-size="${fs}" text-anchor="middle" fill="#2E2A2C" font-weight="700">${it.no}</text>`;
    if(big && it.w > 26 && it.h > 12) svg += `<text x="${x+it.w/2}" y="${y+it.h/2 + fs*1.5}" font-size="${fs*0.7}" text-anchor="middle" fill="#6B6467">${escapeHtml(it.name)} ${it.a}×${it.b}</text>`;
  });
  return `<div class="hint">لوح ${i+1} من ${total} · ${S.board.W}×${S.board.L}${big ? '' : ' · دوس للتكبير'}</div><svg viewBox="-2 -2 ${S.board.L+4} ${S.board.W+4}">${svg}</svg>`;
}
function ksBigSheet(m, i){
  const c = kCompute(kCur()), n = c.nests[m]; if(!n) return;
  const ov = document.createElement('div'); ov.className = 'overlay show'; ov.style.zIndex = 400;
  ov.innerHTML = `<div class="modal" style="max-width:1100px;"><button class="modal-close">×</button><h2>${KMAT[m]} — لوح ${i+1}</h2>${ksSheetSvg(n.sheets[i], i, n.sheets.length, true)}
    <table class="wr-t" style="margin-top:8px;">${c.byMat[m].filter(p=> n.sheets[i].items.some(it=>it.no===p.no)).map(p=>`<tr><td><b>${p.no}</b> · ${escapeHtml(p.name)} <small>${escapeHtml(p.units)}</small></td><td class="v">${p.L} × ${p.W}</td></tr>`).join('')}</table></div>`;
  ov.querySelector('.modal-close').onclick = ()=> ov.remove(); ov.addEventListener('click', e=>{ if(e.target===ov) ov.remove(); });
  document.body.appendChild(ov);
}
// PDF الورشة: الكميات + جدول القطع المترقم + رسومات التقطيع المترقمة
kPdf = async function(){
  const k = kCur(); if(!k || !k.units.length) return;
  const c = kCompute(k), S = kwS();
  showToast('جاري تجهيز الـ PDF...');
  const head = `<div class="wr-top"><div><div class="wr-title">${escapeHtml(k.name)} — كات ليست</div><div class="wr-range">${c.units} وحدة · لوح ${S.board.W}×${S.board.L} · سلاح ${S.kerf} سم · ${S.system==='gola' ? 'جولا' : 'بمقابض'}</div></div></div>`;
  const cards = [`<div class="wr-card">${head}<div class="wr-sec"><div class="wr-h">🧾 الكميات</div><table class="wr-t">${c.items.map(x=>`<tr><td>${escapeHtml(x[1])}</td><td class="v"><b>${x[2]}</b> ${x[3]}</td></tr>`).join('')}</table></div><div class="wr-foot">${escapeHtml(k.name)}</div></div>`];
  Object.entries(c.byMat).filter(([,l])=>l.length).forEach(([m,l])=>{
    const n = c.nests[m];
    cards.push(`<div class="wr-card">${head}<div class="wr-sec"><div class="wr-h">📋 ${KMAT[m]} — ${n ? n.sheets.length + ' لوح' : ''}</div>
      <table class="wr-t"><tr><td><b>#</b></td><td><b>القطعة</b></td><td class="v"><b>المقاس</b></td><td class="v"><b>عدد</b></td><td class="v"><b>لزق</b></td></tr>
      ${l.map(p=>`<tr><td><b>${p.no}</b></td><td>${escapeHtml(p.name)} <small>${escapeHtml(p.units)}</small></td><td class="v">${p.L} × ${p.W}</td><td class="v">${p.qty}</td><td class="v">${p.thick.length ? '▮ ' + p.thick.length : p.thin.length ? '▯ 1' : '—'}</td></tr>`).join('')}</table></div></div>`);
    if(n) n.sheets.forEach((sh,i)=> cards.push(`<div class="wr-card">${head}<div class="wr-sec"><div class="wr-h">🪵 ${KMAT[m]}</div>${ksSheetSvg(sh, i, n.sheets.length, true)}</div></div>`));
  });
  const blob = await renderCardsToPdf(cards);
  await shareBlob(blob, `كات-ليست-${(k.name||'مطبخ').replace(/\s+/g,'-')}.pdf`, 'application/pdf', 'كات ليست المطبخ', null);
};



/* ===== shareKitchenEstimate ===== */
async function shareKitchenEstimate(){
  const card = document.getElementById('kt-card'); if(!card || !window.html2canvas) return;
  const canvas = await html2canvas(card, { scale:2, backgroundColor:'#ffffff' });
  await shareCanvasFile(canvas, 'تسعير-مطبخ-' + (kitchenInput().name || '').replace(/\s+/g,'-'), 'jpg', 'تسعير مطبخ');
}


/* ===== saveKitchenEstimate ===== */
async function saveKitchenEstimate(){
  const k = kitchenInput(), c = kitchenCalc(k);
  if(!c.rows.length){ showToast('اكتب المقاسات الأول'); return; }
  const rec = { ...k, total: c.total, cost: c.cost, date: new Date().toISOString() };
  if(editingKitchenId) Object.assign(state.kitchenEstimates.find(x=>x.id===editingKitchenId), rec);
  else { rec.id = uid(); state.kitchenEstimates.unshift(rec); editingKitchenId = rec.id; }
  renderKitchenSaved(); await saveState(); showToast('✅ اتحفظ');
}


/* ===== editingKitchenId ===== */
let editingKitchenId = null;


/* ===== kPrices ===== */
function kPrices(){ return state.settings.kitchenPrices; }


/* ===== openKitchenPricing ===== */
function openKitchenPricing(id){
  const kp = kPrices();
  document.getElementById('ktMaterial').innerHTML = Object.keys(kp.materials).map(m=>`<option>${escapeHtml(m)}</option>`).join('');
  document.getElementById('ktWorktop').innerHTML = Object.keys(kp.worktops).map(m=>`<option>${escapeHtml(m)}</option>`).join('');
  const k = id ? state.kitchenEstimates.find(x=>x.id===id) : null; editingKitchenId = k ? k.id : null;
  const set = (i,v)=>{ document.getElementById(i).value = v==null ? '' : v; };
  set('ktName', k ? k.name : ''); set('ktLower', k ? k.lowerM : ''); set('ktUpper', k ? k.upperM : ''); set('ktTall', k ? k.tall : '');
  set('ktWorktopM', k ? k.worktopM : ''); set('ktSinks', k ? k.sinks : 1); set('ktAcc', k ? k.acc : ''); set('ktAppl', k ? k.appl : ''); set('ktProfit', k ? k.profit : kp.profit);
  if(k){ set('ktMaterial', k.material); set('ktWorktop', k.worktop); }
  renderKitchenPrices(); renderKitchenCalc(); renderKitchenSaved();
  document.getElementById('overlay-kitchen').classList.add('show');
}


/* ===== kitchenInput ===== */
function kitchenInput(){
  const n = i=> parseFloat(document.getElementById(i).value) || 0;
  return { name: document.getElementById('ktName').value.trim(), material: document.getElementById('ktMaterial').value, worktop: document.getElementById('ktWorktop').value,
    lowerM: n('ktLower'), upperM: n('ktUpper'), tall: n('ktTall'), worktopM: n('ktWorktopM'), sinks: n('ktSinks'), acc: n('ktAcc'), appl: n('ktAppl'), profit: n('ktProfit') };
}


/* ===== kitchenCalc ===== */
function kitchenCalc(k){
  const kp = kPrices(), m = kp.materials[k.material] || Object.values(kp.materials)[0], wt = kp.worktops[k.worktop] || 0;
  const rows = [
    ['وحدات سفلية', k.lowerM, 'م.ط', m.lower], ['وحدات علوية', k.upperM, 'م.ط', m.upper], ['دواليب طويلة', k.tall, 'عدد', m.tall],
    ['رخامة ' + (k.worktop||''), k.worktopM, 'م.ط', wt], ['حوض + خلاط', k.sinks, 'عدد', kp.sink]
  ].filter(r=> r[1]>0).map(r=>({ what:r[0], qty:r[1], unit:r[2], price:r[3], total:r[1]*r[3] }));
  if(k.acc) rows.push({ what:'إكسسوارات', total:k.acc });
  if(k.appl) rows.push({ what:'أجهزة', total:k.appl });
  if(rows.length) rows.push({ what:'تركيب ونقل', total:kp.install });
  const cost = rows.reduce((s,r)=>s+r.total,0);
  const profit = Math.round(cost * (k.profit||0) / 100);
  return { rows, cost, profit, total: cost + profit };
}


/* ===== kitchenCardHtml ===== */
function kitchenCardHtml(k, c){
  return `<div id="kt-card" class="kt-card">
    <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;"><b style="font-size:16px;">🍳 ${escapeHtml(k.name || 'تسعير مطبخ')}</b><span class="hint">${escapeHtml(k.material)}</span></div>
    ${c.rows.length ? c.rows.map(r=>`<div class="kt-row"><span>${escapeHtml(r.what)}${r.qty ? ` <small>(${r.qty} ${r.unit} × ${v2Money(r.price)})</small>` : ''}</span><b>${v2Money(r.total)}</b></div>`).join('') : '<div class="hint">اكتب المقاسات فوق</div>'}
    ${c.rows.length ? `<div class="kt-total"><span>الإجمالي</span><b>${v2Money(c.total)}</b></div>` : ''}
    <div style="font-size:11px;color:#8C8177;margin-top:6px;">${escapeHtml((state.companyInfo && state.companyInfo.name) || 'IBTKAR')} · ${v2FmtDay(new Date().toISOString())}</div>
  </div>
  ${c.rows.length ? `<div class="hint">داخلي: التكلفة ${v2Money(c.cost)} + ربح ${v2Money(c.profit)}</div>` : ''}`;
}


/* ===== renderKitchenCalc ===== */
function renderKitchenCalc(){
  const k = kitchenInput();
  document.getElementById('kt-card-wrap').innerHTML = kitchenCardHtml(k, kitchenCalc(k));
}


/* ===== renderKitchenPrices ===== */
function renderKitchenPrices(){
  const kp = kPrices();
  const inp = (path, v)=> `<input type="number" inputmode="decimal" value="${v}" data-kp="${path}" onchange="setKitchenPrice(this)">`;
  document.getElementById('kt-prices').innerHTML = `
    <table class="kt-ptable"><tr><th>الخامة</th><th>سفلي/م.ط</th><th>علوي/م.ط</th><th>طويل/وحدة</th></tr>
    ${Object.entries(kp.materials).map(([m,v])=>`<tr><td>${escapeHtml(m)}</td><td>${inp('materials|'+m+'|lower', v.lower)}</td><td>${inp('materials|'+m+'|upper', v.upper)}</td><td>${inp('materials|'+m+'|tall', v.tall)}</td></tr>`).join('')}</table>
    <table class="kt-ptable"><tr><th>الرخامة</th><th>سعر م.ط</th></tr>
    ${Object.entries(kp.worktops).map(([m,v])=>`<tr><td>${escapeHtml(m)}</td><td>${inp('worktops|'+m, v)}</td></tr>`).join('')}</table>
    <table class="kt-ptable"><tr><td>حوض + خلاط</td><td>${inp('sink', kp.sink)}</td></tr><tr><td>تركيب ونقل</td><td>${inp('install', kp.install)}</td></tr><tr><td>ربح افتراضي %</td><td>${inp('profit', kp.profit)}</td></tr></table>`;
}


/* ===== setKitchenPrice ===== */
async function setKitchenPrice(el){
  const parts = el.dataset.kp.split('|'), v = parseFloat(el.value) || 0;
  let o = kPrices(); for(let i=0;i<parts.length-1;i++) o = o[parts[i]];
  o[parts[parts.length-1]] = v;
  renderKitchenCalc(); await saveState();
}


/* ===== renderKitchenSaved ===== */
function renderKitchenSaved(){
  const list = state.kitchenEstimates || [];
  document.getElementById('kt-saved').innerHTML = list.length ? list.map(k=>`<div class="pd-row" style="cursor:pointer;" onclick="openKitchenPricing('${k.id}')">
    <div class="pd-row-main"><div class="pd-row-title">🍳 ${escapeHtml(k.name || 'بدون اسم')}</div><div class="pd-row-sub">${escapeHtml(k.material||'')} · ${v2FmtDay(k.date)}</div></div>
    <div class="pd-row-val">${v2Money(k.total)}</div></div>`).join('') : '<div class="no-hist">لسه مفيش</div>';
}
