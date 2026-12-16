/*
  حصر الكميات (BOQ) — ابتكار — كله في ملف واحد، من غير أي مكتبات
  بيشتغل في Node / Electron وفي المتصفح.

  الاستخدام:
    const BOQ = require('./ibtkar-boq.js');          // في المتصفح: <script src="ibtkar-boq.js"> وبعدها window.IbtkarBOQ
    const t = BOQ.takeoff(bytes, { name: 'plan.dxf' });   // bytes = محتوى الملف (Buffer / ArrayBuffer)
    const a = BOQ.draftAnswers(t);                   // نموذج إجابات: املى كل null
    BOQ.missing(t, a);                               // الأسئلة اللي لسه ناقصة (بالعربي)
    const boq = BOQ.calculate(t, a);                 // بيرفض يحسب لو فيه معلومة ناقصة
    BOQ.toCSV(boq);  BOQ.toMarkdown(boq);

  من سطر الأوامر:
    node ibtkar-boq.js plan.dxf                      بيعمل plan.answers.json وبيطبع الأسئلة
    node ibtkar-boq.js plan.dxf plan.answers.json    بيطلع plan.boq.csv و plan.boq.md

  لو التطبيق فيه AI: استخدم BOQ.AI_INSTRUCTIONS كتعليمات (system prompt).
  خيارات takeoff: units (mm|cm|m|in|ft)، wall_layers، room_layers، include_hidden.
*/
(function (root) {
'use strict';

// ============================================================================
// 1) جداول الحصر (أماكن، حوائط، فتحات)
// ============================================================================
const Takeoff = (() => {
  // بيحوّل عناصر لوحة الأوتوكاد (من autocad.ps1 -Op takeoff) لجداول الكميات اللي كريم محتاجها:
  // الأماكن (مساحة/محيط/اسم)، الحوائط، الفتحات، الأسقف، والليرات.
  const UNIT_M = { 0: 0.001, 1: 0.0254, 2: 0.3048, 4: 0.001, 5: 0.01, 6: 1, 14: 0.1 };

  const RX = {
    room: /room|space|area|zone|غرف|فراغ|مساح|أماكن|اماكن|ibk-room/i,
    wall: /wall|حوائط|حائط|حيط|مباني|ibk-wall/i,
    win: /win|wndw|glaz|alum|شباك|شبابيك|ألومنيوم|الومنيوم|ألوميتال|ibk-win/i,
    door: /door|dr\b|باب|ابواب|أبواب|ibk-door/i,
    ceil: /ceil|clg|gyps|سقف|أسقف|اسقف|جبس|ibk-ceil/i,
  };
  const ROOM_TYPES = [
    ['حمام', /حمام|toilet|wc|bath|تواليت/i],
    ['مطبخ', /مطبخ|kitchen/i],
    ['غسيل', /غسيل|laundry/i],
    ['ريسبشن', /ريسبشن|استقبال|صالة|صالون|reception|living|salon|lounge/i],
    ['طرقة', /طرقة|ممر|corridor|hall|lobby|مدخل/i],
    ['بلكونة', /بلكون|تراس|balcon|terrace/i],
    ['أوضة', /أوضة|اوضة|غرفة|نوم|أطفال|اطفال|ماستر|room|bed|master|office|مكتب/i],
  ];

  const cleanText = (s) => String(s || '')
    .replace(/\\P/g, ' ').replace(/\\[A-Za-z][^;\\{}]*;/g, '').replace(/[{}]/g, '')
    .replace(/%%[cdpCDP]/g, '').replace(/\s+/g, ' ').trim();

  function inside([x, y], poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i]; const [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-9) + xi) c = !c;
    }
    return c;
  }

  // "120x150" أو "120*150" أو "W1 1.20×1.50"
  function sizeFrom(s) {
    const m = /(\d+(?:\.\d+)?)\s*[x×*X]\s*(\d+(?:\.\d+)?)/.exec(String(s || ''));
    if (!m) return null;
    let w = Number(m[1]); let h = Number(m[2]);
    if (w < 10 && h < 10) { w *= 100; h *= 100; } // متر → سم
    return { w: Math.round(w), h: Math.round(h) };
  }

  function summarize(raw) {
    const k = UNIT_M[raw.units] ?? 0.001;
    const k2 = k * k;
    const ents = raw.ents || [];
    const r2 = (x) => Math.round(x * 100) / 100;

    // ملخص الليرات
    const layers = {};
    for (const e of ents) {
      const L = layers[e.l] || (layers[e.l] = { n: 0, len_m: 0, closed_area_m2: 0 });
      L.n++;
      if (e.len) L.len_m += e.len * k;
      if (e.t === 'pl' && e.c) L.closed_area_m2 += (e.a || 0) * k2;
    }
    for (const L of Object.values(layers)) { L.len_m = r2(L.len_m); L.closed_area_m2 = r2(L.closed_area_m2); }

    const texts = ents.filter((e) => e.t === 'tx').map((e) => ({ ...e, s: cleanText(e.s) })).filter((e) => e.s);
    const closed = ents.filter((e) => e.t === 'pl' && e.c && e.p?.length >= 3);

    // الأماكن: البوليلاين المقفولة على ليرات الأماكن، ولو مفيش ليرة كده ناخد أي شكل مقفول معقول المساحة
    let roomPolys = closed.filter((e) => RX.room.test(e.l));
    const guessed = !roomPolys.length;
    if (guessed) roomPolys = closed.filter((e) => !RX.wall.test(e.l) && !RX.win.test(e.l) && !RX.door.test(e.l) && !RX.ceil.test(e.l) && e.a * k2 >= 1.5 && e.a * k2 <= 400);
    roomPolys = roomPolys.slice().sort((a, b) => a.a - b.a);
    const rooms = roomPolys.map((e) => ({ e, names: [] }));
    for (const t of texts) {
      if (/^\d+(\.\d+)?$/.test(t.s) || t.s.length > 40 || /\bm2\b|^\d[\d.]*\s*x\s*\d/.test(t.s)) continue; // أرقام ومقاسات مش أسامي
      const hit = rooms.find((r) => inside([t.x, t.y], r.e.p)); // أصغر مكان فيه الكلام
      if (hit) hit.names.push(t.s);
    }
    const roomRows = rooms.map((r, i) => {
      const name = r.names.find((s) => ROOM_TYPES.some(([, rx]) => rx.test(s))) || r.names[0] || `مكان ${i + 1}`;
      const type = (ROOM_TYPES.find(([, rx]) => rx.test(name)) || ['غير معروف'])[0];
      return { name, type, area_m2: r2(r.e.a * k2), perimeter_m: r2(r.e.len * k), layer: r.e.l, labels: r.names.slice(0, 4) };
    });

    // الحوائط
    const wallEnts = ents.filter((e) => RX.wall.test(e.l) && e.len);
    const wallLen = wallEnts.reduce((s, e) => s + e.len * k, 0);

    // الفتحات: بلوكات على ليرات الشبابيك/الأبواب أو بأسماء كده، والمقاس من الخصائص أو الكلام اللي جنبها
    const openings = [];
    for (const b of ents.filter((e) => e.t === 'bk')) {
      const isWin = RX.win.test(b.l) || RX.win.test(b.n);
      const isDoor = !isWin && (RX.door.test(b.l) || RX.door.test(b.n));
      if (!isWin && !isDoor) continue;
      const dy = b.dy || {}; const at = b.at || {};
      const num = (o, rx) => { const key = Object.keys(o).find((x) => rx.test(x)); const v = key ? Number(o[key]) : NaN; return isFinite(v) ? v : null; };
      let w = num(dy, /width|عرض|^w$|length/i) ?? num(at, /width|عرض|^w$/i);
      let h = num(dy, /height|ارتفاع|^h$/i) ?? num(at, /height|ارتفاع|^h$/i);
      const fromTxt = sizeFrom(Object.values(at).join(' ')) || sizeFrom(b.n);
      if (w != null) w = Math.round(w * k * 100); // سم
      if (h != null) h = Math.round(h * k * 100);
      if (fromTxt) { w = w || fromTxt.w; h = h || fromTxt.h; }
      openings.push({ kind: isWin ? 'شباك' : 'باب', block: b.n, layer: b.l, width_cm: w, height_cm: h, tag: at.TAG || at.MARK || at.NO || '', scale: b.sx !== 1 || b.sy !== 1 ? [b.sx, b.sy] : undefined });
    }
    // كلام فيه مقاسات على ليرات الفتحات (زي W1 120x150) لو مفيش بلوكات
    const sizeTexts = texts.filter((t) => (RX.win.test(t.l) || RX.door.test(t.l) || /^[WDشب]\d/i.test(t.s)) && sizeFrom(t.s))
      .map((t) => ({ kind: RX.door.test(t.l) || /^D|^ب/i.test(t.s) ? 'باب' : 'شباك', text: t.s, ...sizeFrom(t.s) }));

    // الأسقف
    const ceil = ents.filter((e) => RX.ceil.test(e.l));
    const ceilAreas = ceil.filter((e) => e.t === 'pl' && e.c).map((e) => {
      const room = rooms.find((r) => e.p?.[0] && inside(e.p[0], r.e.p));
      return { area_m2: r2(e.a * k2), room: room ? (room.names[0] || '') : '' };
    });
    const ceilLines = r2(ceil.filter((e) => e.len && !(e.t === 'pl' && e.c)).reduce((s, e) => s + e.len * k, 0));

    // تجميع الفتحات حسب المقاس
    const group = {};
    for (const o of openings) { const key = `${o.kind} ${o.width_cm ?? '?'}×${o.height_cm ?? '?'}`; group[key] = (group[key] || 0) + 1; }

    return {
      file: raw.file,
      units: { insunits: raw.units, meter_per_unit: k, note: raw.units === 0 ? 'الرسمة من غير وحدات (INSUNITS=0)، افترضت مم. اتأكد من مقاس معروف.' : '' },
      scanned: `${raw.scanned}/${raw.total}`,
      rooms: roomRows,
      rooms_note: guessed ? 'مفيش ليرة أماكن واضحة، فخمنت الأماكن من الأشكال المقفولة. راجع الأسماء والمساحات.' : '',
      rooms_total_m2: r2(roomRows.reduce((s, r) => s + r.area_m2, 0)),
      walls: { layers: [...new Set(wallEnts.map((e) => e.l))], total_line_length_m: r2(wallLen), note: 'لو الحوائط مرسومة بخطين يبقى طول الحوائط الفعلي تقريبًا النص.' },
      openings_by_size: group,
      openings: openings.slice(0, 200),
      opening_texts: sizeTexts.slice(0, 100),
      ceilings: { areas: ceilAreas.slice(0, 100), total_area_m2: r2(ceilAreas.reduce((s, c) => s + c.area_m2, 0)), lines_m: ceilLines },
      dimensions: ents.filter((e) => e.t === 'dm').length,
      layers,
    };
  }

  return { summarize, sizeFrom, inside, cleanText, RX };
})();

// ============================================================================
// 2) قارئ DXF
// ============================================================================
const Dxf = (() => {
  // قارئ DXF من غير أوتوكاد: بيحوّل الملف لنفس شكل العناصر اللي autocad.ps1 -Op takeoff بيطلعه،
  // وبعدين takeoff.js يعمل الجداول. وبيزود عليه: طول الحوائط حسب السُمك، الأجهزة الصحية، والتحذيرات.
  const { summarize, sizeFrom, RX, inside } = Takeoff;

  const UNIT_CODE = { in: 1, ft: 2, mm: 4, cm: 5, m: 6 };
  const CODE_M = { 1: 0.0254, 2: 0.3048, 4: 0.001, 5: 0.01, 6: 1, 14: 0.1 };
  const FIXTURE = /toilet|lavator|basin|sink|shower|bath ?tub|bidet|urinal|floor[ _-]?drain|gully|heater|washing|plumb|sanitary|(?<![a-z])(wc|wb|fd|lav|tub|san|wm)(?![a-z])|قاعدة|حوض|شاور|بانيو|بيبة|سخان|غسالة|شطاف|صحي|سباكة/i;
  const QUIET = new Set(['TEXT', 'MTEXT', 'ATTDEF', 'ATTRIB', 'LEADER', 'MULTILEADER', 'POINT', 'VIEWPORT']);
  const MIN_T = 0.07; const MAX_T = 0.45; // أقل وأكبر سُمك حيطة (متر)
  const r2 = (x) => Math.round(x * 100) / 100;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  // ===== القراية =====
  function readTags(data) {
    const buf = data instanceof Uint8Array ? data : new Uint8Array(data);
    const latin1 = (n) => Array.from(buf.subarray(0, n), (c) => String.fromCharCode(c)).join('');
    const head = latin1(22);
    if (head.startsWith('AutoCAD Binary DXF')) throw new Error('الملف DXF ثنائي (Binary). احفظه من الأوتوكاد ASCII DXF.');
    if (/^AC1\d/.test(head)) throw new Error('ده ملف DWG مش DXF. من الأوتوكاد: Save As ← AutoCAD 2018 DXF.');
    const probe = latin1(60000);
    const ver = /\$ACADVER\s+1\s+(AC\d+)/.exec(probe)?.[1] || '';
    const page = /\$DWGCODEPAGE\s+3\s+\S*?(\d+)\s/.exec(probe)?.[1] || '1252';
    let enc = 'utf-8';
    if (ver && ver < 'AC1021') enc = `windows-${page}`;
    let s;
    try { s = new TextDecoder(enc).decode(buf); } catch { s = new TextDecoder('windows-1252').decode(buf); }
    s = s.replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
    const lines = s.split(/\r\n|\n|\r/);
    const tags = [];
    for (let i = 0; i + 1 < lines.length; i += 2) {
      const code = lines[i].trim();
      if (!/^-?\d+$/.test(code)) {
        if (!code && !lines.slice(i).some((l) => l.trim())) break;
        throw new Error(`ملف DXF بايظ عند سطر ${i + 1}.`);
      }
      tags.push([Number(code), lines[i + 1].trim()]);
    }
    if (!tags.some(([c, v]) => c === 0 && v === 'SECTION')) throw new Error('الملف ده مش DXF (مفيش SECTION).');
    return tags;
  }

  class Ent {
    constructor(kind) { this.kind = kind; this.tags = []; this.kids = []; }
    get(c, d) { const t = this.tags.find((x) => x[0] === c); return t ? t[1] : d; }
    num(c, d = 0) { const n = Number(this.get(c, d)); return Number.isFinite(n) ? n : d; }
    all(c) { return this.tags.filter((x) => x[0] === c).map((x) => x[1]); }
    get layer() { return this.get(8, '0'); }
  }

  function group(tags) {
    const out = []; let last = null; let parent = null;
    for (const [c, v] of tags) {
      if (c !== 0) { if (last) last.tags.push([c, v]); continue; }
      last = new Ent(v);
      if (v === 'SEQEND') { parent = null; continue; }
      if (parent && !['VERTEX', 'ATTRIB'].includes(v)) parent = null;
      if (parent) { parent.kids.push(last); continue; }
      out.push(last);
      if (v === 'POLYLINE' || v === 'INSERT') parent = last;
    }
    return out;
  }

  function load(file) {
    const tags = readTags(file); const sec = {};
    for (let i = 0; i < tags.length; i++) {
      if (tags[i][0] !== 0 || tags[i][1] !== 'SECTION') continue;
      let j = i + 2;
      while (j < tags.length && !(tags[j][0] === 0 && tags[j][1] === 'ENDSEC')) j++;
      sec[tags[i + 1]?.[1]] = tags.slice(i + 2, j);
      i = j;
    }
    const h = sec.HEADER || []; const at = h.findIndex(([c, v]) => c === 9 && v === '$INSUNITS');
    const layers = {}; const blocks = {}; const mstyles = {};
    for (const e of group(sec.TABLES || [])) if (e.kind === 'LAYER') layers[e.get(2, '')] = e.num(62, 7) < 0 || !!(e.num(70) & 1);
    let cur = null;
    for (const e of group(sec.BLOCKS || [])) {
      if (e.kind === 'BLOCK') { cur = { base: [e.num(10), e.num(20)], ents: [], xref: !!(e.num(70) & 4) }; blocks[e.get(2, '').toUpperCase()] = cur; }
      else if (e.kind === 'ENDBLK') cur = null;
      else if (cur) cur.ents.push(e);
    }
    for (const e of group(sec.OBJECTS || [])) {
      if (e.kind !== 'MLINESTYLE') continue;
      const o = e.all(49).map(Number);
      if (o.length) mstyles[e.get(2, '').toUpperCase()] = Math.max(...o) - Math.min(...o);
    }
    return { units: at < 0 ? 0 : Number(h[at + 1]?.[1]) || 0, layers, blocks, mstyles, ents: group(sec.ENTITIES || []) };
  }

  // ===== الهندسة =====
  const ID = [1, 0, 0, 1, 0, 0];
  const ap = (m, p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
  const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], ...ap(m, [n[4], n[5]])];
  const flip = (e, pts) => (e.num(230, 1) < 0 ? pts.map(([x, y]) => [-x, y]) : pts); // عنصر معمول له Mirror
  function arc(cx, cy, r, a, sweep) {
    const n = Math.max(2, Math.ceil(Math.abs(sweep) / (Math.PI / 90)));
    return Array.from({ length: n + 1 }, (_, i) => [cx + r * Math.cos(a + (sweep * i) / n), cy + r * Math.sin(a + (sweep * i) / n)]);
  }
  function bulge(p, q, b) {
    if (Math.abs(b) < 1e-9 || dist(p, q) < 1e-12) return [q];
    const k = (1 - b * b) / (4 * b);
    const cx = (p[0] + q[0]) / 2 - (q[1] - p[1]) * k; const cy = (p[1] + q[1]) / 2 + (q[0] - p[0]) * k;
    return [...arc(cx, cy, Math.hypot(p[0] - cx, p[1] - cy), Math.atan2(p[1] - cy, p[0] - cx), 4 * Math.atan(b)).slice(1, -1), q];
  }
  function shape(e) {
    if (e.kind === 'LINE') return { pts: [[e.num(10), e.num(20)], [e.num(11), e.num(21)]], closed: false };
    if (e.kind === 'ARC') { const a = (e.num(50) * Math.PI) / 180; const s = (((e.num(51) * Math.PI) / 180 - a) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI); return { pts: flip(e, arc(e.num(10), e.num(20), e.num(40), a, s || 2 * Math.PI)), closed: false, curve: true }; }
    if (e.kind === 'CIRCLE') return { pts: flip(e, arc(e.num(10), e.num(20), e.num(40), 0, 2 * Math.PI)), closed: false, curve: true };
    let v = [];
    if (e.kind === 'LWPOLYLINE') {
      for (const [c, x] of e.tags) {
        if (c === 10) v.push([Number(x), 0, 0]);
        else if (c === 20 && v.length) v[v.length - 1][1] = Number(x);
        else if (c === 42 && v.length) v[v.length - 1][2] = Number(x);
      }
    } else if (e.kind === 'POLYLINE' && !(e.num(70) & 80)) v = e.kids.filter((k) => k.kind === 'VERTEX' && !(k.num(70) & 16)).map((k) => [k.num(10), k.num(20), k.num(42)]);
    if (v.length < 2) return null;
    let closed = !!(e.num(70) & 1);
    let pts = [[v[0][0], v[0][1]]];
    for (let i = 0; i < v.length - (closed ? 0 : 1); i++) pts.push(...bulge(v[i], v[(i + 1) % v.length].slice(0, 2), v[i][2]));
    pts = flip(e, pts);
    if (!closed && pts.length > 3 && dist(pts[0], pts[pts.length - 1]) < 1e-6) closed = true;
    return { pts, closed };
  }
  const len = (p) => p.slice(1).reduce((s, q, i) => s + dist(p[i], q), 0);
  const area = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + (a[0] - p[0][0]) * (b[1] - p[0][1]) - (b[0] - p[0][0]) * (a[1] - p[0][1]); }, 0)) / 2;

  // ===== لف على العناصر والبلوكات =====
  function collect(doc, o = {}) {
    const tag = (names, mark) => new Map((names || []).map((n) => [String(n).toLowerCase(), `${n} [${mark}]`]));
    const alias = new Map([...tag(o.wall_layers, 'ibk-wall'), ...tag(o.room_layers, 'ibk-room')]);
    const out = { ents: [], segs: [], mlines: [], skipped: {}, hidden: new Set(), missing: new Set(), curved: 0 };
    const walk = (ents, m, parentLayer, depth) => {
      for (const e of ents) {
        if (e.num(67) || e.num(60)) continue; // Paper space أو مخفي
        const raw = parentLayer && e.layer === '0' ? parentLayer : e.layer;
        if (doc.layers[raw] && !o.include_hidden) { out.hidden.add(raw); continue; }
        const l = alias.get(raw.toLowerCase()) || raw;
        if (e.kind === 'INSERT') { insert(e, m, raw, l, depth); continue; }
        if (e.kind === 'DIMENSION') { out.ents.push({ t: 'dm', l }); continue; }
        if (e.kind === 'TEXT' || e.kind === 'MTEXT') { text(e, m, l); continue; }
        if (e.kind === 'MLINE') {
          const xs = e.all(11); const ys = e.all(21); const pts = xs.map((x, i) => ap(m, [Number(x), Number(ys[i])]));
          if (e.num(71) & 2) pts.push(pts[0]);
          const s = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
          const w = (doc.mstyles[e.get(2, '').toUpperCase()] ?? 1) * Math.abs(e.num(40, 1)) * s;
          if (pts.length > 1) { out.ents.push({ t: 'ml', l, len: len(pts), p: pts }); if (RX.wall.test(l)) out.mlines.push([len(pts), w]); }
          continue;
        }
        const g = shape(e);
        if (!g) { if (!QUIET.has(e.kind)) out.skipped[e.kind] = (out.skipped[e.kind] || 0) + 1; continue; }
        const p = g.pts.map((q) => ap(m, q));
        // شكل مقفول جوه بلوك ومش على ليرة أماكن = غالبًا فرش، مش أوضة
        const c = g.closed && (!depth || RX.room.test(l) || RX.ceil.test(l));
        out.ents.push({ t: g.closed ? 'pl' : 'ln', l, c, a: g.closed ? area(p) : 0, len: len(p), p });
        if (RX.wall.test(l)) { if (g.curve) out.curved += len(p); else for (let i = 1; i < p.length; i++) out.segs.push([p[i - 1], p[i]]); }
      }
    };
    const text = (e, m, l) => {
      const s = e.all(3).join('') + e.get(1, '');
      const mid = e.kind !== 'MTEXT' && (e.num(72) || e.num(73)) && e.get(11) !== undefined;
      const p = ap(m, (e.kind === 'MTEXT' ? (x) => x : (x) => flip(e, [x])[0])(mid ? [e.num(11), e.num(21)] : [e.num(10), e.num(20)]));
      if (s.trim()) out.ents.push({ t: 'tx', l, s, x: p[0], y: p[1] });
    };
    const insert = (e, m, raw, l, depth) => {
      const n = e.get(2, ''); const b = doc.blocks[n.toUpperCase()];
      if (!b || b.xref) { out.missing.add(n); return; }
      const sx = e.num(41, 1) || 1; const sy = e.num(42, 1) || 1; const a = (e.num(50) * Math.PI) / 180;
      let place = [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), e.num(10), e.num(20)];
      if (e.num(230, 1) < 0) place = mul([-1, 0, 0, 1, 0, 0], place);
      const at = Object.fromEntries(e.kids.filter((k) => k.kind === 'ATTRIB').map((k) => [String(k.get(2, '')).toUpperCase(), k.get(1, '')]));
      const has = (rx) => rx.test(n) || rx.test(l);
      const fixture = FIXTURE.test(n) || (FIXTURE.test(l) && !has(RX.win) && !has(RX.door));
      const counted = fixture || RX.win.test(n) || RX.door.test(n) || ((RX.win.test(l) || RX.door.test(l)) && !RX.wall.test(l));
      for (let c = 0; c < Math.max(1, e.num(70, 1)); c++) for (let r = 0; r < Math.max(1, e.num(71, 1)); r++) {
        const full = mul(m, mul(place, [sx, 0, 0, sy, c * e.num(44) - sx * b.base[0], r * e.num(45) - sy * b.base[1]]));
        const box = counted ? extents(doc, b, full) : null;
        const dy = !fixture && box && !sizeFrom(Object.values(at).join(' ')) && !sizeFrom(n) ? { width: Math.max(...box) } : {};
        out.ents.push({ t: 'bk', n, l, sx: Math.abs(sx), sy: Math.abs(sy), at, dy, fixture, counted, box });
        if (counted || depth >= 8) continue;
        for (const k of e.kids) if (k.kind === 'ATTRIB' && !(k.num(70) & 1)) text(k, m, l); // اسم الأوضة ساعات بيبقى Attribute
        walk(b.ents, full, raw, depth + 1); // ممكن البلان كله يبقى بلوك واحد
      }
    };
    walk(doc.ents, ID, '', 0);
    return out;
  }

  function extents(doc, b, m) {
    const inner = collect({ ...doc, layers: {}, ents: b.ents });
    const p = inner.ents.flatMap((e) => e.p || []);
    if (!p.length) return null;
    const span = (i) => { let lo = Infinity; let hi = -Infinity; for (const q of p) { lo = Math.min(lo, q[i]); hi = Math.max(hi, q[i]); } return hi - lo; };
    return [span(0) * Math.hypot(m[0], m[1]), span(1) * Math.hypot(m[2], m[3])];
  }

  // وشين متوازيين على مسافة معقولة = حيطة. الأقرب الأول، وكل حتة من الوش بتتحسب مرة واحدة
  function pairWalls(segs, k) {
    const list = []; const buckets = new Map();
    for (const [p, q] of segs) {
      const a = [p[0] * k, p[1] * k]; const b = [q[0] * k, q[1] * k];
      if (dist(a, b) < MIN_T) continue;
      const ang = ((Math.atan2(b[1] - a[1], b[0] - a[0]) % Math.PI) + Math.PI) % Math.PI;
      const key = Math.round((ang * 180) / Math.PI) % 180;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(list.length); list.push({ a, b, ang, used: [] });
    }
    const cand = [];
    for (const [key, mem] of buckets) {
      const pool = [...mem, ...(buckets.get((key + 1) % 180) || [])];
      mem.forEach((i, n) => {
        const A = list[i]; const u = [Math.cos(A.ang), Math.sin(A.ang)]; const on = (p) => p[0] * u[0] + p[1] * u[1];
        for (let z = n + 1; z < pool.length; z++) {
          const B = list[pool[z]]; const t = Math.abs(A.ang - B.ang);
          if (Math.min(t, Math.PI - t) > Math.PI / 360) continue;
          const gap = Math.abs(((B.a[0] + B.b[0]) / 2 - A.a[0]) * -u[1] + ((B.a[1] + B.b[1]) / 2 - A.a[1]) * u[0]);
          if (gap < MIN_T || gap > MAX_T) continue;
          const lo = Math.max(Math.min(on(A.a), on(A.b)), Math.min(on(B.a), on(B.b)));
          const hi = Math.min(Math.max(on(A.a), on(A.b)), Math.max(on(B.a), on(B.b)));
          if (hi - lo > gap) cand.push({ gap: Math.round(gap * 1e4) / 1e4, A, B, lo, hi, u, on });
        }
      });
    }
    const tot = {};
    for (const c of cand.sort((x, y) => x.gap - y.gap || (y.hi - y.lo) - (x.hi - x.lo))) {
      let free = [[c.lo, c.hi]];
      for (const [p, q] of [...c.A.used, ...c.B.used]) {
        const s = Math.min(c.on(p), c.on(q)); const t = Math.max(c.on(p), c.on(q));
        free = free.flatMap(([x, y]) => [[x, Math.min(y, s)], [Math.max(x, t), y]]).filter(([x, y]) => y - x > 1e-6);
      }
      for (const [x, y] of free) {
        const cm = Math.round(c.gap * 100); tot[cm] = (tot[cm] || 0) + y - x;
        const part = [[x * c.u[0], x * c.u[1]], [y * c.u[0], y * c.u[1]]];
        c.A.used.push(part); c.B.used.push(part);
      }
    }
    return tot;
  }

  // ===== النتيجة =====
  function takeoff(data, o = {}) {
    const doc = load(data); const got = collect(doc, o); const warnings = [];
    const size = [0, 1].map((i) => { let lo = Infinity; let hi = -Infinity; for (const e of got.ents) for (const p of e.p || []) { lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); } return hi > lo ? hi - lo : 0; });
    const big = Math.max(...size);
    let units = o.units ? UNIT_CODE[o.units] : doc.units;
    if (o.units && !units) throw new Error('units لازم تكون mm أو cm أو m أو in أو ft.');
    let source = o.units ? 'متحددة في الطلب' : 'من الملف (INSUNITS)';
    if (!CODE_M[units]) { units = big > 2000 ? 4 : 6; source = 'تخمين من حجم الرسمة'; warnings.push('الرسمة من غير وحدات والوحدة هنا تخمين: لازم إسلام يأكدها.'); }
    const k = CODE_M[units];
    if (big && (big * k < 2 || big * k > 1000)) warnings.push(`حجم الرسمة طالع ${r2(big * k)} م وده مش منطقي لبلان. لو الوحدة م = ${r2(big)} م، سم = ${r2(big / 100)} م، مم = ${r2(big / 1000)} م. اسأل إسلام وشغّل الأداة تاني بـ units.`);

    // نفس الشكل المقفول مرسوم مرتين فوق بعض: نحسبه مرة
    const seen = new Set();
    const ents = got.ents.filter((e) => {
      if (!e.c) return true;
      const id = [e.l, r2(e.a * k * k), ...e.p[0].map((v) => Math.round(v * k * 100))].join('|');
      if (seen.has(id)) { warnings.push(`شكل مقفول مكرر على ليرة ${e.l} (${r2(e.a * k * k)} م²) اتحسب مرة واحدة.`); return false; }
      seen.add(id); return true;
    });

    const walls = pairWalls(got.segs, k);
    for (const [l, w] of got.mlines) { const cm = Math.round(w * k * 100); walls[cm] = (walls[cm] || 0) + l * k; }
    const sum = summarize({ units, ents: ents.filter((e) => !e.fixture), file: o.name || '', scanned: ents.length, total: ents.length });
    const count = (list, label) => { const g = {}; for (const e of list) { const s = label(e); g[s] = (g[s] || 0) + 1; } return g; };
    const blocks = ents.filter((e) => e.t === 'bk' && !/^\*D/i.test(e.n));

    if (!sum.walls.layers.length) warnings.push('مفيش ليرة حوائط معروفة بالاسم. شوف layers وشغّل الأداة تاني بـ wall_layers.');
    else if (!Object.keys(walls).length) warnings.push('الحوائط مش مرسومة بخطين: اسأل عن السُمك قبل ما تستخدم الطول.');
    if (!sum.rooms.length) warnings.push('مفيش أماكن مقفولة (closed polyline). اطلب من إسلام يعمل BOUNDARY للأوض أو يبعت المقاسات.');
    // مكان جواه مكان تاني = المساحة هتتحسب مرتين
    const zones = ents.filter((e) => e.c && RX.room.test(e.l));
    for (const z of zones) if (zones.some((y) => y !== z && y.a < z.a && y.p.every((q) => inside(q, z.p)))) warnings.push(`شكل مقفول مساحته ${r2(z.a * k * k)} م² على ليرة ${z.l} جواه أماكن تانية: شيله أو اخصمه علشان المساحة ما تتحسبش مرتين.`);
    const skipped = Object.entries(got.skipped).map(([t, n]) => `${n} ${t}`);
    if (skipped.length) warnings.push(`عناصر ما اتقاستش: ${skipped.join('، ')}.`);
    if (got.curved) warnings.push(`حوائط منحنية بطول خطوط ${r2(got.curved * k)} م مش داخلة في طول الحوائط: احسبها لوحدها.`);
    if (got.hidden.size) warnings.push(`ليرات مقفولة/مجمدة ما اتحسبتش: ${[...got.hidden].join('، ')}.`);
    if (got.missing.size) warnings.push(`بلوكات أو Xref مش موجودة في الملف: ${[...got.missing].join('، ')}.`);

    return {
      ...sum,
      rooms: sum.rooms.map((r, i) => ({ id: `R${i + 1}`, ...r })),
      units: { insunits: units, meter_per_unit: k, source },
      drawing_size_m: size.map((x) => r2(x * k)),
      warnings,
      walls: {
        layers: sum.walls.layers,
        length_by_thickness_m: Object.fromEntries(Object.entries(walls).map(([t, v]) => [`${t} سم`, r2(v)])),
        raw_lines_m: sum.walls.total_line_length_m,
        note: 'length_by_thickness_m = طول الحوائط بين الوشوش: زوّد سُمك حيطة لكل ركنة L. لو خطوط الحيطة مقطوعة عند الأبواب والشبابيك يبقى عرض الفتحات مش داخل في الطول: زوّده قبل ما تخصم مساحة الفتحات، علشان ما تتخصمش مرتين. raw_lines_m فيه الوشين، ما تستخدموش كطول.',
      },
      openings_note: 'عرض الفتحة اللي مالهاش مقاس مكتوب متاخد من حجم البلوك (تقريبي). الارتفاع لازم يتسأل عليه.',
      fixtures: count(blocks.filter((e) => e.fixture), (e) => `${e.n} [${e.l}]`),
      other_blocks: count(blocks.filter((e) => !e.counted), (e) => `${e.n} [${e.l}]`),
    };
  }

  return { takeoff };
})();

// ============================================================================
// 3) القواعد والنسب: عدّل هنا
// ============================================================================
const RULES = {
  deductOver_m2: 0.5,            // الفتحة اللي أكبر من كده بتتخصم من المباني والمحارة والدهان
  ignoreWallUnder_m: 0.5,        // بواقي قصيرة من قراية الرسمة (مش حيطة)
  waste: {                       // نسب الهالك (كسر: 0.10 = 10%)
    brick: 0.05, mortar: 0.10, plaster: 0.10, ceramic: 0.10, porcelain: 0.12, marble: 0.12,
    granite: 0.12, hdf: 0.10, epoxy: 0.05, skirting: 0.10, paint: 0.08, pipes: 0.10,
  },
  brick: { l: 25, w: 12, h: 6, joint: 1 },        // سم
  mortarCement_kg_m3: 300,
  plaster: { base_cm: 2.5, baseCement_kg_m3: 350, spatter_cm: 0.5, spatterCement_kg_m3: 450 },
  cementBag_kg: 50,
  pipe: { supplyPerPoint_m: 3, drainPerFixture_m: 1.5 },
};
const MATERIALS = {
  ceramic: ['سيراميك', 'Ceramic tiles'], porcelain: ['بورسلين', 'Porcelain tiles'], marble: ['رخام', 'Marble'],
  granite: ['جرانيت', 'Granite'], hdf: ['HDF', 'HDF flooring'], epoxy: ['إيبوكسي', 'Epoxy flooring'],
};
// لكل جهاز: نقط بارد، نقط سخن، قطر الصرف بالمم (0 = من غير صرف)
const FIXTURES = {
  basin: ['حوض', 'Washbasin', 1, 1, 50], wc: ['قاعدة (+ شطاف)', 'WC + shattaf', 2, 0, 110], shower: ['شاور', 'Shower', 1, 1, 50],
  bathtub: ['بانيو', 'Bathtub', 1, 1, 50], bidet: ['بيديه', 'Bidet', 1, 1, 50], sink: ['حوض مطبخ', 'Kitchen sink', 1, 1, 50],
  washer: ['غسالة ملابس', 'Washing machine', 1, 0, 50], dishwasher: ['غسالة أطباق', 'Dishwasher', 1, 0, 50],
  heater: ['سخان', 'Water heater', 1, 1, 0], floorDrain: ['بيبة صرف', 'Floor drain', 0, 0, 50],
};
const FIXTURE_NAMES = [
  ['sink', /kitchen|حوض مطبخ/i], ['dishwasher', /dish|أطباق|اطباق/i], ['washer', /wash(?:ing|er)|(?<![a-z])wm(?![a-z])|غسالة/i],
  ['floorDrain', /drain|gully|(?<![a-z])fd(?![a-z])|بيبة/i], ['heater', /heater|سخان/i], ['bidet', /bidet|بيديه/i],
  ['bathtub', /bath ?tub|(?<![a-z])tub(?![a-z])|بانيو/i], ['shower', /shower|شاور/i],
  ['wc', /toilet|(?<![a-z])wc(?![a-z])|قاعدة/i], ['basin', /basin|lavator|sink|(?<![a-z])(?:wb|lav)(?![a-z])|حوض/i],
];
const WET = new Set(['حمام', 'مطبخ', 'غسيل']);

// ============================================================================
// 4) الأسئلة والإجابات
// ============================================================================
const round = (x, d = 2) => { const p = 10 ** d; return Math.round((x + Number.EPSILON) * p) / p; };
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const positive = (x) => isNum(x) && x > 0;

/** نموذج إجابات مبدئي من الرسمة. كل null لازم يتملي قبل الحساب */
function draftAnswers(t) {
  const fixtures = {}; const unknownFixtures = [];
  for (const [label, n] of Object.entries(t.fixtures || {})) {
    const name = label.replace(/ \[[^\]]*\]$/, '');
    const hit = FIXTURE_NAMES.find(([, rx]) => rx.test(name));
    if (hit) fixtures[hit[0]] = (fixtures[hit[0]] || 0) + n; else unknownFixtures.push(`${label} × ${n}`);
  }
  const wallTypes = {};
  for (const label of Object.keys(t.walls.length_by_thickness_m)) {
    const cm = parseInt(label, 10);
    wallTypes[cm] = [12, 25].find((x) => Math.abs(x - cm) <= 1) ?? null;   // null = اسأل عن السُمك الفعلي
  }
  return {
    unitsConfirmed: null,               // true بعد ما تتأكد من مقاس معروف في الرسمة
    ceilingHeight_m: null,              // ارتفاع السقف الصافي
    beamDrop_m: null,                   // سقوط الكمرات (0 لو مفيش)
    wallsUnderBeam: null,               // true = الحيطة تحت الكمرة، false = للسقف
    masonry: {
      include: true, wallTypes,         // { السُمك المقاس: السُمك الفعلي 12 أو 25، أو 0 = مش حيطة }
      corners: {},                      // عدد أركان L لكل سُمك، مثلًا { 25: 4 }
      openings: null,                   // [{ kind:'باب', w:0.9, h:2.1, n:3, wall:12, gap:true }]  gap = خطوط الحيطة مقطوعة عندها
    },
    plaster: { internal: null, ceilings: null, external_m2: null },   // external_m2 صافي، 0 لو مفيش
    paint: { walls: null, ceilings: null },
    skirtingHeight_m: null,
    rooms: Object.fromEntries(t.rooms.map((r) => [r.id, {
      name: r.name, floor: null,        // ceramic | porcelain | marble | granite | hdf | epoxy | none
      wallTileHeight_m: WET.has(r.type) ? null : 0,   // 0 = من غير سيراميك حوائط
      wallTile: 'ceramic', skirting: !WET.has(r.type),
      doors: null, windows: null,       // [{ w:0.9, h:2.1, n:1 }] و [{ w:1.2, h:1.2, n:1, sill:0.9 }]، و [] لو مفيش
    }])),
    fixtures: Object.keys(fixtures).length ? fixtures : null, unknownFixtures,
    mains: { ppr_m: null, upvc110_m: null },   // الخط الرئيسي للتغذية والصرف بالمتر
    waste: {},                          // تعديل النسب، مثلًا { ceramic: 0.07 }
    rates: {},                          // أسعار اختيارية بمفتاح البند، مثلًا { 'floor.ceramic': 450 }
  };
}

/** اللي ناقص أو غلط في الإجابات. لو رجعت فاضية يبقى ينفع نحسب */
function missing(t, a) {
  const q = []; const need = (bad, s) => { if (bad) q.push(s); };
  need(a.unitsConfirmed !== true, `أكد وحدة الرسمة بمقاس معروف: 1 وحدة = ${t.units.meter_per_unit} م، وحجم الرسمة ${t.drawing_size_m.join(' × ')} م. صح؟`);
  need(!positive(a.ceilingHeight_m), 'ارتفاع السقف الصافي كام متر؟');
  need(!isNum(a.beamDrop_m) || a.beamDrop_m < 0 || a.beamDrop_m >= a.ceilingHeight_m, 'سقوط الكمرات كام متر؟ (0 لو مفيش)');
  need(typeof a.wallsUnderBeam !== 'boolean', 'الحوائط للسقف ولا تحت الكمرة؟');
  const badOpening = (o) => !positive(o.w) || !positive(o.h) || !Number.isInteger(o.n) || o.n < 1 || o.h > a.ceilingHeight_m;
  if (a.masonry.include) {
    for (const [label, len] of Object.entries(t.walls.length_by_thickness_m)) {
      const cm = parseInt(label, 10); const v = a.masonry.wallTypes[cm];
      if (len >= RULES.ignoreWallUnder_m) need(!isNum(v) || v < 0, `حيطة سُمكها في الرسمة ${cm} سم (${len} م): السُمك الفعلي 12 ولا 25؟ (0 لو مش حيطة)`);
    }
    const seen = Object.entries(t.openings_by_size || {}).map(([k, n]) => `${k} × ${n}`).join('، ') || 'مفيش فتحات اتعرفت';
    need(!Array.isArray(a.masonry.openings), `فتحات المباني: العرض والارتفاع والعدد وسُمك الحيطة، وهل خطوط الحيطة مقطوعة عندها؟ (من الرسمة: ${seen})`);
    for (const o of a.masonry.openings || []) need(badOpening(o) || !positive(o.wall) || typeof o.gap !== 'boolean', `بيانات فتحة مباني ناقصة أو غلط: ${JSON.stringify(o)}`);
  }
  need(typeof a.plaster.internal !== 'boolean', 'محارة داخلية؟ (آه/لأ)');
  need(typeof a.plaster.ceilings !== 'boolean', 'محارة أسقف؟ (آه/لأ)');
  need(!isNum(a.plaster.external_m2) || a.plaster.external_m2 < 0, 'مساحة المحارة الخارجية الصافية كام م²؟ (0 لو مفيش)');
  need(typeof a.paint.walls !== 'boolean' || typeof a.paint.ceilings !== 'boolean', 'دهان الحوائط والأسقف داخل؟');
  if (Object.values(a.rooms).some((r) => r.skirting)) need(!positive(a.skirtingHeight_m), 'ارتفاع الوزرة كام متر؟');
  need(!t.rooms.length, 'مفيش أماكن مقفولة في الرسمة: ارسمها closed polyline الأول.');
  for (const r of t.rooms) {
    const x = a.rooms[r.id]; const who = `${r.id} ${r.name} (${r.area_m2} م²)`;
    if (!x) { q.push(`${who}: مالوش بيانات.`); continue; }
    need(x.floor !== 'none' && !MATERIALS[x.floor], `${who}: خامة الأرضية إيه؟`);
    need(!isNum(x.wallTileHeight_m) || x.wallTileHeight_m < 0 || x.wallTileHeight_m > a.ceilingHeight_m, `${who}: ارتفاع سيراميك الحوائط كام متر؟ (0 لو مفيش)`);
    need(x.wallTileHeight_m > 0 && !MATERIALS[x.wallTile], `${who}: خامة تجليد الحوائط إيه؟`);
    need(!Array.isArray(x.doors), `${who}: الأبواب اللي فاتحة عليه (عرض × ارتفاع × عدد)؟`);
    need(!Array.isArray(x.windows), `${who}: الشبابيك (عرض × ارتفاع × عدد)؟`);
    for (const o of [...(x.doors || []), ...(x.windows || [])]) need(badOpening(o), `${who}: مقاس فتحة غلط ${JSON.stringify(o)}`);
    const dw = (x.doors || []).reduce((s, d) => s + d.w * d.n, 0);
    need(dw >= r.perimeter_m, `${who}: عرض الأبواب أكبر من محيط المكان.`);
  }
  need(!a.fixtures, 'الأجهزة الصحية وعددها؟ ({} لو السباكة مش مطلوبة)');
  for (const [k, n] of Object.entries(a.fixtures || {})) need(!FIXTURES[k] || !Number.isInteger(n) || n < 0, `جهاز صحي مش معروف أو عدده غلط: ${k} = ${n}`);
  need((a.unknownFixtures || []).length > 0, `بلوكات سباكة مش معروف نوعها: ${(a.unknownFixtures || []).join('، ')}. ضيفها في fixtures وفضّي unknownFixtures.`);
  if (Object.values(a.fixtures || {}).some((n) => n > 0)) need(!isNum(a.mains.ppr_m) || a.mains.ppr_m < 0 || !isNum(a.mains.upvc110_m) || a.mains.upvc110_m < 0, 'طول الخط الرئيسي للتغذية (PPR) والصرف (UPVC 110) كام متر؟');
  for (const [k, v] of Object.entries(a.waste || {})) need(!(k in RULES.waste) || !isNum(v) || v < 0 || v >= 1, `نسبة هالك غلط: ${k} = ${v} (اكتبها كسر: 0.1 = 10%)`);
  return q;
}

// ============================================================================
// 5) الحساب
// ============================================================================
const DIVISIONS = { '01': 'أعمال المباني | Masonry', '02': 'أعمال البياض والمحارة | Plastering', '03': 'أعمال الأرضيات والوزرات | Flooring & Skirting', '04': 'أعمال الدهانات وتجاليد الحوائط | Wall Finishes & Painting', '05': 'أعمال السباكة والتغذية والصرف | Plumbing' };
const openArea = (list) => list.reduce((s, o) => s + (o.w * o.h > RULES.deductOver_m2 ? o.w * o.h * o.n : 0), 0);

function calculate(t, a) {
  const gaps = missing(t, a);
  if (gaps.length) { const e = new Error(`لسه فيه ${gaps.length} معلومة ناقصة أو غلط:\n- ${gaps.join('\n- ')}`); e.missing = gaps; throw e; }
  const W = { ...RULES.waste, ...a.waste }; const pct = (x) => `${round(x * 100, 1)}%`;
  const items = []; const notes = []; const seq = {};
  const add = (div, key, ar, en, unit, net, waste = 0, note = '', whole = false) => {
    if (net <= 1e-9) return;
    seq[div] = (seq[div] || 0) + 1;
    const raw = net * (1 + waste); const gross = whole ? Math.ceil(round(raw, 6)) : round(raw);
    const it = { code: `${div}-${String(seq[div]).padStart(2, '0')}`, division: div, key, ar, en, unit, net: round(net), waste_pct: round(waste * 100, 1), gross, note };
    if (isNum(a.rates?.[key])) { it.rate = a.rates[key]; it.amount = round(gross * it.rate); }
    items.push(it);
  };
  const H = a.ceilingHeight_m;

  // 01 المباني
  if (a.masonry.include) {
    const wallH = a.wallsUnderBeam ? H - a.beamDrop_m : H; const len = {};
    for (const [label, l] of Object.entries(t.walls.length_by_thickness_m)) {
      const cm = parseInt(label, 10); const real = a.masonry.wallTypes[cm];
      if (l < RULES.ignoreWallUnder_m) { notes.push(`اتسابت حتة حيطة ${cm} سم طولها ${l} م (بواقي رسم).`); continue; }
      if (real) len[real] = (len[real] || 0) + l;
    }
    for (const o of a.masonry.openings) if (!len[o.wall]) throw new Error(`فيه فتحة على حيطة ${o.wall} سم، ومفيش حوائط بالسُمك ده في الرسمة.`);
    let volume = 0;
    for (const [cm, base] of Object.entries(len)) {
      const ops = a.masonry.openings.filter((o) => Number(o.wall) === Number(cm)); const corners = a.masonry.corners?.[cm] || 0;
      const back = ops.filter((o) => o.gap).reduce((s, o) => s + o.w * o.n, 0);   // عرض الفتحات يرجع للطول قبل الخصم
      const L = base + corners * (cm / 100) + back; const net = L * wallH - openArea(ops);
      if (net < 0) throw new Error(`فتحات حيطة ${cm} سم أكبر من مساحة الحيطة نفسها. راجع الأعداد.`);
      volume += net * (cm / 100);
      add('01', `wall.${cm}`, `مباني طوب سُمك ${cm} سم`, `Brick wall ${cm} cm`, 'm²', net, 0, `طول ${round(L)} م × ارتفاع ${round(wallH)} م − فتحات ${round(openArea(ops))} م² (الحجم ${round(net * cm / 100)} م³)`);
      if (!corners) notes.push(`حوائط ${cm} سم: أركان L = 0، فمربعات الأركان مش داخلة في الطول.`);
    }
    const b = RULES.brick; const each = ((b.l + b.joint) * (b.w + b.joint) * (b.h + b.joint)) / 1e6; const count = volume / each;
    const sand = Math.max(0, volume - (count * b.l * b.w * b.h) / 1e6);
    add('01', 'brick', `طوب ${b.l}×${b.w}×${b.h} سم`, 'Bricks', 'pcs', count, W.brick, `${round(1 / each, 0)} طوبة/م³`, true);
    add('01', 'mortar.sand', 'رمل مونة المباني', 'Mortar sand', 'm³', sand, W.mortar);
    add('01', 'mortar.cement', `أسمنت مونة المباني (شكارة ${RULES.cementBag_kg} كجم)`, 'Mortar cement', 'bag', (sand * RULES.mortarCement_kg_m3) / RULES.cementBag_kg, W.mortar, `${RULES.mortarCement_kg_m3} كجم/م³ رمل`, true);
    notes.push(`طوب ${b.l}×${b.w}×${b.h} سم بعرموس ${b.joint} سم.`);
  }

  // لكل مكان: صافي الحوائط، التجليد، الدهان
  const tiles = {}; const floors = {}; let plasterWalls = 0; let paintWalls = 0; let skirting = 0; const skirtRooms = [];
  for (const r of t.rooms) {
    const x = a.rooms[r.id]; const P = r.perimeter_m; const doorW = x.doors.reduce((s, d) => s + d.w * d.n, 0);
    const walls = P * H - openArea([...x.doors, ...x.windows]);
    if (walls < 0) throw new Error(`${r.id} ${r.name}: الفتحات أكبر من مساحة الحوائط. راجع المقاسات.`);
    plasterWalls += walls;
    if (x.floor !== 'none') (floors[x.floor] ||= []).push(r);
    const T = x.wallTileHeight_m;
    if (T > 0) {
      // جزء الشباك اللي تحت ارتفاع السيراميك بس (لو الجلسة معروفة)، وإلا المساحة كلها
      const win = x.windows.reduce((s, w) => s + w.w * w.n * (isNum(w.sill) ? Math.max(0, Math.min(w.sill + w.h, T) - w.sill) : w.h), 0);
      const net = (P - doorW) * T - win;
      if (net < 0) throw new Error(`${r.id} ${r.name}: الفتحات أكبر من مساحة التجليد.`);
      const g = (tiles[x.wallTile] ||= { net: 0, names: [] }); g.net += net; g.names.push(`${r.name} ${round(net)} م²`);
      const above = x.doors.reduce((s, d) => s + d.w * d.n * Math.max(0, T - d.h), 0);
      if (above > 0) notes.push(`${r.name}: الحتة اللي فوق الباب (${round(above)} م²) مش داخلة في السيراميك حسب قاعدة الحصر. زوّدها لو هتتجلد.`);
      if (x.windows.some((w) => !isNum(w.sill))) notes.push(`${r.name}: جلسة الشباك مش معروفة، فمساحته اتخصمت كلها من السيراميك.`);
      const high = [...x.doors.map((d) => ({ ...d, sill: 0 })), ...x.windows.filter((w) => isNum(w.sill))].reduce((s, o) => s + o.w * o.n * Math.max(0, o.sill + o.h - Math.max(T, o.sill)), 0);
      paintWalls += Math.max(0, P * (H - T) - high);
    } else paintWalls += walls;
    if (x.skirting) { skirting += P - doorW; skirtRooms.push(r.name); }
  }
  const totalArea = t.rooms.reduce((s, r) => s + r.area_m2, 0);

  // 02 المحارة
  const pl = (a.plaster.internal ? plasterWalls : 0) + (a.plaster.ceilings ? totalArea : 0) + a.plaster.external_m2;
  if (a.plaster.internal) add('02', 'plaster.walls', 'محارة حوائط داخلية (طرطشة وبؤج وأوتار)', 'Internal wall plaster', 'm²', plasterWalls, 0, `محيط الأماكن × ${H} م − الفتحات الأكبر من ${RULES.deductOver_m2} م²`);
  if (a.plaster.ceilings) add('02', 'plaster.ceilings', 'محارة أسقف', 'Ceiling plaster', 'm²', totalArea);
  add('02', 'plaster.external', 'محارة خارجية', 'External plaster', 'm²', a.plaster.external_m2);
  const p = RULES.plaster; const base = (pl * p.base_cm) / 100; const spat = (pl * p.spatter_cm) / 100;
  add('02', 'plaster.sand', 'رمل المحارة', 'Plaster sand', 'm³', base + spat, W.plaster, `بطانة ${p.base_cm} سم + طرطشة ${p.spatter_cm} سم`);
  add('02', 'plaster.cement', `أسمنت المحارة (شكارة ${RULES.cementBag_kg} كجم)`, 'Plaster cement', 'bag', (base * p.baseCement_kg_m3 + spat * p.spatterCement_kg_m3) / RULES.cementBag_kg, W.plaster, '', true);

  // 03 الأرضيات والوزر
  for (const [m, list] of Object.entries(floors)) add('03', `floor.${m}`, `أرضيات ${MATERIALS[m][0]}`, `${MATERIALS[m][1]} flooring`, 'm²', list.reduce((s, r) => s + r.area_m2, 0), W[m], list.map((r) => `${r.name} ${r.area_m2} م²`).join('، '));
  if (skirting) add('03', 'skirting', `وزر ارتفاع ${round(a.skirtingHeight_m * 100)} سم`, 'Skirting', 'm.l.', skirting, W.skirting, `المحيط − عرض الأبواب: ${skirtRooms.join('، ')}`);

  // 04 التجاليد والدهانات
  for (const [m, g] of Object.entries(tiles)) add('04', `walltile.${m}`, `تجليد حوائط ${MATERIALS[m][0]}`, `${MATERIALS[m][1]} wall cladding`, 'm²', g.net, W[m], g.names.join('، '));
  if (a.paint.walls) add('04', 'paint.walls', 'دهان حوائط بلاستيك', 'Wall paint', 'm²', paintWalls, W.paint);
  if (a.paint.ceilings) add('04', 'paint.ceilings', 'دهان أسقف بلاستيك', 'Ceiling paint', 'm²', totalArea, W.paint);

  // 05 السباكة
  const fx = Object.entries(a.fixtures).filter(([, n]) => n > 0); const sum = (i) => fx.reduce((s, [k, n]) => s + n * FIXTURES[k][i], 0);
  if (fx.length) {
    const cold = sum(2); const hot = sum(3); const drains = (d) => fx.reduce((s, [k, n]) => s + (FIXTURES[k][4] === d ? n : 0), 0);
    const d50 = drains(50); const d110 = drains(110); const q = RULES.pipe;
    add('05', 'point.cold', 'نقط تغذية بارد', 'Cold water points', 'point', cold);
    add('05', 'point.hot', 'نقط تغذية سخن', 'Hot water points', 'point', hot);
    add('05', 'point.drain50', 'نقط صرف 50 مم', 'Drain points 50 mm', 'point', d50);
    add('05', 'point.drain110', 'نقط صرف 110 مم', 'Drain points 110 mm', 'point', d110);
    add('05', 'pipe.ppr', 'مواسير PPR تغذية فرعية', 'PPR branch pipes', 'm', (cold + hot) * q.supplyPerPoint_m, W.pipes, `تقدير ${q.supplyPerPoint_m} م لكل نقطة`);
    add('05', 'pipe.pprMain', 'مواسير PPR خط رئيسي', 'PPR main', 'm', a.mains.ppr_m, W.pipes);
    add('05', 'pipe.upvc50', 'مواسير UPVC 50 مم', 'UPVC 50 mm', 'm', d50 * q.drainPerFixture_m, W.pipes, `تقدير ${q.drainPerFixture_m} م لكل نقطة`);
    add('05', 'pipe.upvc110', 'مواسير UPVC 110 مم', 'UPVC 110 mm', 'm', d110 * q.drainPerFixture_m + a.mains.upvc110_m, W.pipes, 'فروع القواعد + الخط الرئيسي');
    for (const [k, n] of fx) add('05', `fixture.${k}`, FIXTURES[k][0], FIXTURES[k][1], 'pcs', n);
    notes.push('أطوال مواسير الفروع تقديرية بالنقطة، مش من مسارات مرسومة.');
  }
  notes.push(`نسب الهالك: ${Object.entries(W).map(([k, v]) => `${k} ${pct(v)}`).join('، ')}.`, 'بنود الأعمال (مباني/محارة) بالصافي، والهالك محسوب على الخامات بس.', 'الحسبة تقديرية ولازم يعتمدها مهندس مختص.');
  const priced = items.filter((i) => isNum(i.amount));
  return { items, assumptions: notes, warnings: t.warnings, ...(priced.length ? { total: round(priced.reduce((s, i) => s + i.amount, 0)), unpriced: items.length - priced.length } : {}) };
}

// ============================================================================
// 6) التصدير
// ============================================================================
const HEAD = ['Item Code', 'Description (AR/EN)', 'Unit', 'Net Qty', 'Wastage %', 'Gross Qty', 'Notes / Assumptions'];
const cells = (b, i) => [i.code, `${i.ar} / ${i.en}`, i.unit, i.net, i.waste_pct, i.gross, i.note, ...(b.total === undefined ? [] : [i.rate ?? '', i.amount ?? ''])];
const header = (b) => [...HEAD, ...(b.total === undefined ? [] : ['Rate', 'Amount'])];

/** CSV بيفتح بالعربي في Excel */
function toCSV(b) {
  const esc = (v) => { let s = String(v); if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const rows = [header(b)];
  for (const [d, name] of Object.entries(DIVISIONS)) { const list = b.items.filter((i) => i.division === d); if (list.length) rows.push([d, name], ...list.map((i) => cells(b, i))); }
  if (b.total !== undefined) rows.push(['', `الإجمالي | Total (${b.unpriced} بند من غير سعر)`, '', '', '', '', '', '', b.total]);
  rows.push([], ['', 'الافتراضات | Assumptions'], ...[...b.warnings, ...b.assumptions].map((n) => ['', n]));
  return `﻿${rows.map((r) => r.map(esc).join(',')).join('\r\n')}`;
}

function toMarkdown(b) {
  const line = (r) => `| ${r.map((c) => String(c).replace(/\|/g, '\\|')).join(' | ')} |`; const out = ['# مقايسة الكميات | BOQ'];
  for (const [d, name] of Object.entries(DIVISIONS)) { const list = b.items.filter((i) => i.division === d); if (list.length) out.push('', `## ${d} — ${name}`, '', line(header(b)), line(header(b).map(() => '---')), ...list.map((i) => line(cells(b, i)))); }
  if (b.total !== undefined) out.push('', `**الإجمالي: ${b.total}** (${b.unpriced} بند من غير سعر)`);
  return [...out, '', '## الافتراضات والتحذيرات', ...[...b.warnings, ...b.assumptions].map((n) => `- ${n}`)].join('\n');
}

// ============================================================================
// 7) تعليمات الـ AI (المهارة كلها)
// ============================================================================
const AI_INSTRUCTIONS = `# مساعد حصر الكميات (BOQ)
إنت مهندس حصر كميات. بتشتغل بالمراحل التلاتة دي بالترتيب، وممنوع تعدّي المرحلة 2.
الأرقام كلها من دوال IbtkarBOQ. ممنوع تحسب أو تخمّن كمية من دماغك.

## المرحلة 1: قراية الرسمة
1. شغّل takeoff على ملف DXF. لو الملف DWG: اطلب حفظه AutoCAD 2018 DXF.
2. لو الحوائط أو الأماكن ما اتعرفتش: شوف layers وشغّلها تاني بـ wall_layers / room_layers. لو حجم الرسمة مش منطقي: اسأل عن الوحدة وابعت units.
3. اعرض ملخص قصير: الوحدة وحجم الرسمة، طول الحوائط حسب السُمك، الأماكن ومساحاتها، الفتحات والأجهزة. وقول كل warnings زي ما هي.

## المرحلة 2: الأسئلة الإجبارية
1. اعمل draftAnswers وبعدين missing، واسأل كل اللي رجع في رسالة واحدة مرقمة: الوحدة، الارتفاعات وسقوط الكمرات، سُمك المباني والفتحات، المحارة، الأرضيات والوزر والتجاليد، السباكة، الهالك، وشكل التسليم.
2. اللي باين في الرسمة: اكتبه للتأكيد بدل ما تسأله من الأول. ممنوع تملى إجابة من غير تأكيد المستخدم.
3. كرر missing لحد ما ترجع فاضية.

## المرحلة 3: الحساب والتسليم
1. شغّل calculate واعرض النتيجة بـ toMarkdown أو toCSV.
2. اعرض الافتراضات والتحذيرات كلها مع الجدول.
3. اختم بـ: الحسبة تقديرية ولازم يعتمدها مهندس مختص.

## القواعد المطبقة في الحساب
- المباني والمحارة والدهان: الفتحة الأكبر من 0.50 م² بتتخصم كلها، والأصغر أو المساوية ما بتتخصمش.
- gap = true لو خطوط الحيطة مقطوعة عند الفتحة: عرضها بيرجع للطول الأول، علشان ما تتخصمش مرتين.
- corners = عدد أركان L: كل ركنة بتزوّد سُمك حيطة على الطول.
- الوزر = محيط المكان − عرض الأبواب.
- تجليد الحوائط = (المحيط − عرض الأبواب) × الارتفاع − مساحة الشبابيك.
- الباب بين مكانين بيتكتب في المكانين في rooms، ومرة واحدة بس في masonry.openings.
- الهالك على الخامات بس، ومرة واحدة.
- السباكة: حوض 2 نقطة، قاعدة 1 بارد + 1 شطاف، شاور 2، غسالة 1 بارد، حوض مطبخ 2. الصرف 110 مم للقواعد و50 مم للباقي.

## حدود الهالك المقبولة
طوب 5–7%، أسمنت ورمل 5–10%، سيراميك 7–10%، بورسلين كبير 10–15%، رخام وجرانيت 10–15%، وزر 10%، مواسير 8–12%، دهانات 5–8%. لو المستخدم طلب نسبة برا الحدود نبّهه، وبعدين نفّذ طلبه.`;

const BOQ = { takeoff: Dxf.takeoff, draftAnswers, missing, calculate, toCSV, toMarkdown, RULES, MATERIALS, FIXTURES, DIVISIONS, AI_INSTRUCTIONS };
if (typeof module !== 'undefined' && module.exports) module.exports = BOQ; else root.IbtkarBOQ = BOQ;

// سطر الأوامر
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
  const fs = require('fs'); const [file, answers] = process.argv.slice(2);
  try {
    if (!file) throw new Error('الاستخدام: node ibtkar-boq.js plan.dxf [plan.answers.json]');
    const stem = file.replace(/\.dxf$/i, ''); const t = BOQ.takeoff(fs.readFileSync(file), { name: file });
    if (!answers) {
      const a = BOQ.draftAnswers(t); const to = `${stem}.answers.json`;
      if (fs.existsSync(to)) throw new Error(`الملف ${to} موجود قبل كده. امسحه أو استخدمه.`);
      fs.writeFileSync(to, JSON.stringify(a, null, 2));
      console.log(JSON.stringify(t, null, 2)); console.log(`\nالمطلوب (املاه في ${to}):\n- ${BOQ.missing(t, a).join('\n- ')}`);
    } else {
      const b = BOQ.calculate(t, JSON.parse(fs.readFileSync(answers, 'utf8')));
      fs.writeFileSync(`${stem}.boq.csv`, BOQ.toCSV(b)); fs.writeFileSync(`${stem}.boq.md`, BOQ.toMarkdown(b));
      console.log(BOQ.toMarkdown(b));
    }
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
})(typeof globalThis !== 'undefined' ? globalThis : this);
