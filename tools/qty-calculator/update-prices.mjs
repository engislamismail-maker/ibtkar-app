#!/usr/bin/env node
// تحديث أسعار حاسبات الكميات (ابتكار) من مواقع الموردين — من غير أي مكتبات، Node 18 أو أحدث.
//
// الاستخدام:
//   node update-prices.mjs            يحدّث prices.json و prices.js ويكتب last-update.md و price-history.csv
//   node update-prices.mjs --dry      يجيب الأسعار ويطبع التقرير من غير ما يغيّر أي ملف
//
// من برنامج تاني (Node / Electron):
//   import { updatePrices } from './update-prices.mjs';
//   const report = await updatePrices({ dir: '<فولدر الحزمة>' });   // report.changed / report.failed / report.review
//
// القواعد:
//   - كل بند مربوط بمنتج ومقاس محدد على الموقع (prices.json → parts). مفيش تخمين بالاسم.
//   - لو الموقع ما ردّش أو المنتج اختفى: السعر القديم بيفضل زي ما هو ويتكتب في التقرير.
//   - لو السعر اتغيّر أكتر من 35% مرة واحدة: مش بيتطبّق لوحده، بيستنى مراجعة (غالبًا المنتج اتغيّر على الموقع).
//   - البنود اللي مصدرها بيمنع البرامج الأوتوماتيك (المشرقي) أو اختفت (موان): بتتحدّث يدوي من الحاسبة.
//   - مفيش أي محاولة لتخطي حماية المواقع: طلب عادي باسم البرنامج، ولو اتحجب بنسجّل ده وخلاص.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const UA = 'IbtkarPriceUpdater/1.0 (quantity calculator price refresh)';
const MAX_JUMP = 0.35;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round2 = (x) => Math.round(x * 100) / 100;

async function getJSON(url, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(45000) });
      const t = await r.text();
      if (/Just a moment|cf-chl|challenge-platform/i.test(t)) throw new Error(`الموقع حجب الطلب (${r.status})`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return JSON.parse(t);
    } catch (e) { last = e; await sleep(1500 * (i + 1)); }
  }
  throw last;
}

// ===== المواقع =====
const bnaiaCache = new Map();
async function bnaia(part) {
  // بناية: البحث باسم المنتج بالظبط، وبعدين نختار نفس المنتج ونفس المقاس (variant) بالـ id
  if (!bnaiaCache.has(part.q)) {
    bnaiaCache.set(part.q, getJSON(`https://dashboard.bnaia.com/api/v1/products?search=${encodeURIComponent(part.q)}&per_page=30&paginated=ok`).then((j) => j.data || []));
    await sleep(350);
  }
  const list = await bnaiaCache.get(part.q);
  const p = list.find((x) => x.id === part.pid);
  if (!p) throw new Error('المنتج مش لاقيه على بناية (ممكن اتشال)');
  const v = (p.variants || []).find((x) => x.id === part.vid);
  if (!v) throw new Error('المقاس ده اتشال من صفحة المنتج');
  const price = Number(v.real_price);
  if (!(price > 0)) throw new Error('مفيش سعر');
  return { price, stock: v.remaining_stock ?? v.stock };
}

async function mahgoub(part) {
  const j = await getJSON(`https://www.mahgoub.com/on/demandware.store/Sites-mahgoub-Site/ar_EG/Product-ShowQuickView?pid=${encodeURIComponent(part.pid)}`);
  const pr = j?.product?.price;
  const price = Number(pr?.sales?.value ?? pr?.list?.value);
  if (!(price > 0)) throw new Error('مفيش سعر على محجوب');
  await sleep(350);
  return { price, stock: j?.product?.available === false ? 0 : undefined };
}

const SITES = { bnaia, mahgoub };
const SITE_AR = { bnaia: 'بناية', mahgoub: 'محجوب', mashreqy: 'المشرقي', mawan: 'موان', none: '—' };

// ===== التحديث =====
export async function updatePrices({ dir = HERE, dry = false, log = () => {} } = {}) {
  const file = path.join(dir, 'prices.json');
  const db = JSON.parse(fs.readFileSync(file, 'utf8'));
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const report = { at: now.toISOString(), changed: [], same: 0, failed: [], review: [], manual: [] };

  for (const it of db.items) {
    let total = 0; let anyAuto = false; let anyFail = false;
    for (const part of it.parts) {
      const fn = SITES[part.site];
      if (!fn || part.manual) { total += Number(part.last || 0); continue; }
      anyAuto = true;
      try {
        const r = await fn(part);
        part.live = round2(r.price);
        part.checkedAt = today;
        part.error = undefined;
        total += r.price * (part.mult || 1);
      } catch (e) {
        anyFail = true;
        part.error = String(e?.message || e);
        total += Number(part.last ?? 0) * (part.mult || 1);
        report.failed.push({ id: it.id, item: it.item, site: SITE_AR[part.site], error: part.error });
      }
    }
    if (!anyAuto) { report.manual.push({ id: it.id, item: it.item, price: it.price, why: it.parts.map((p) => p.manual).filter(Boolean)[0] }); continue; }
    const next = round2(total);
    const old = Number(it.price);
    if (Math.abs(next - old) < 0.01) { report.same++; if (!anyFail) it.status = 'ok'; continue; }
    if (old > 0 && Math.abs(next - old) / old > MAX_JUMP) {
      it.pending = { price: next, at: today };
      it.status = 'review';
      report.review.push({ id: it.id, item: it.item, old, next });
      continue;
    }
    report.changed.push({ id: it.id, item: it.item, old, next, pct: old ? ((next - old) / old) * 100 : 0 });
    it.price = next;
    it.pending = undefined;
    it.updatedAt = today;
    it.status = anyFail ? 'partial' : 'ok';
    for (const part of it.parts) if (part.live != null && !part.error) part.last = part.live;
  }
  for (const it of db.items) for (const part of it.parts) if (part.live != null && !part.error) { part.last = part.live; delete part.live; }
  db.checkedAt = now.toISOString();
  if (report.changed.length) db.updated = today;

  log(summary(report));
  if (!dry) {
    writeAll(dir, db);
    fs.writeFileSync(path.join(dir, 'last-update.md'), reportMd(report, db), 'utf8');
    const hist = path.join(dir, 'price-history.csv');
    if (!fs.existsSync(hist)) fs.writeFileSync(hist, '﻿date,id,item,old,new\n', 'utf8');
    fs.appendFileSync(hist, report.changed.map((c) => [today, c.id, c.item, c.old, c.next].map(csv).join(',')).join('\n') + (report.changed.length ? '\n' : ''), 'utf8');
  }
  return report;
}

/** prices.json + prices.js (الحاسبة بتقرا prices.js علشان تشتغل حتى لو اتفتحت من file://) */
export function writeAll(dir, db) {
  fs.writeFileSync(path.join(dir, 'prices.json'), JSON.stringify(db, null, 1), 'utf8');
  const slim = {
    updated: db.updated, checkedAt: db.checkedAt,
    items: db.items.map((i) => ({ tab: i.tab, key: i.key, item: i.item, price: i.price, source: i.source, note: i.note, updatedAt: i.updatedAt, status: i.status, manual: i.parts.every((p) => p.manual) ? 1 : 0, pending: i.pending?.price })),
  };
  fs.writeFileSync(path.join(dir, 'prices.js'), `// اتعمل أوتوماتيك من update-prices.mjs — ما تعدّلوش بإيدك\nwindow.IBTKAR_PRICES=${JSON.stringify(slim)};\n`, 'utf8');
}

/** تعديل يدوي لسعر بند (للبنود اللي مصدرها مش بيسمح بالتحديث الأوتوماتيك) */
export function setManualPrice({ dir = HERE, id, price }) {
  const db = JSON.parse(fs.readFileSync(path.join(dir, 'prices.json'), 'utf8'));
  const it = db.items.find((x) => x.id === id);
  if (!it) throw new Error(`بند مش موجود: ${id}`);
  it.price = round2(Number(price)); it.updatedAt = new Date().toISOString().slice(0, 10); it.status = 'manual'; it.pending = undefined;
  if (it.parts.length === 1) it.parts[0].last = it.price;
  writeAll(dir, db);
  return it;
}

/** قبول سعر مستني مراجعة (اتغيّر أكتر من 35%) */
export function acceptPending({ dir = HERE, id }) {
  const db = JSON.parse(fs.readFileSync(path.join(dir, 'prices.json'), 'utf8'));
  const it = db.items.find((x) => x.id === id);
  if (!it?.pending) throw new Error('مفيش سعر مستني مراجعة للبند ده');
  it.price = it.pending.price; it.updatedAt = it.pending.at; it.pending = undefined; it.status = 'ok';
  for (const p of it.parts) if (!p.manual) p.last = round2(it.price / (p.mult || 1));
  writeAll(dir, db);
  return it;
}

const csv = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const money = (x) => Number(x).toLocaleString('en-US', { maximumFractionDigits: 2 });
function summary(r) {
  return `اتغيّر ${r.changed.length} · زي ما هو ${r.same} · مستني مراجعة ${r.review.length} · فشل ${r.failed.length} · يدوي ${r.manual.length}`;
}
function reportMd(r, db) {
  const L = [`# تحديث الأسعار — ${r.at.slice(0, 16).replace('T', ' ')}`, '', summary(r), ''];
  if (r.changed.length) L.push('## اتغيّر', '', '| البند | قبل | دلوقتي | التغيير |', '|---|---:|---:|---:|', ...r.changed.map((c) => `| ${c.item} | ${money(c.old)} | ${money(c.next)} | ${c.pct > 0 ? '+' : ''}${c.pct.toFixed(1)}% |`), '');
  if (r.review.length) L.push('## مستني مراجعتك (اتغيّر أكتر من 35% — اتأكد إن المنتج ما اتغيّرش على الموقع)', '', ...r.review.map((c) => `- ${c.item}: ${money(c.old)} ← ${money(c.next)}  (id: \`${c.id}\`)`), '');
  if (r.failed.length) L.push('## ماتحدّثش (فضل على آخر سعر)', '', ...r.failed.map((c) => `- ${c.item} — ${c.site}: ${c.error}`), '');
  if (r.manual.length) L.push('## بنود بتتحدّث يدوي', '', ...r.manual.map((c) => `- ${c.item}: ${money(c.price)} — ${c.why}`), '');
  L.push(`آخر تاريخ اتغيّر فيه سعر: ${db.updated}`);
  return L.join('\n') + '\n';
}

// ===== سطر الأوامر =====
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const dry = process.argv.includes('--dry');
  updatePrices({ dry, log: (s) => console.log(s) })
    .then((r) => {
      for (const c of r.changed) console.log(`  ${c.item}: ${money(c.old)} → ${money(c.next)} (${c.pct > 0 ? '+' : ''}${c.pct.toFixed(1)}%)`);
      for (const c of r.review) console.log(`  ⚠ مراجعة: ${c.item}: ${money(c.old)} → ${money(c.next)}`);
      for (const c of r.failed) console.log(`  ✗ ${c.item} (${c.site}): ${c.error}`);
      if (dry) console.log('(تجربة — ماتغيّرش أي ملف)');
    })
    .catch((e) => { console.error('فشل التحديث:', e?.message || e); process.exit(1); });
}
