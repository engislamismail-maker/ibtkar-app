// بيحط الحاسبة (calculator.html + prices.js) جوه draft/index.html كنص واحد.
// الاستخدام بعد تحديث الأسعار:  node tools/qty-calculator/embed.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const target = join(here, '..', '..', 'draft', 'index.html');
const calc = readFileSync(join(here, 'calculator.html'), 'utf8');
const prices = readFileSync(join(here, 'prices.js'), 'utf8');
const tag = '<script src="prices.js"></script>';
if (!calc.includes(tag)) throw new Error('calculator.html: مش لاقي سطر prices.js');
// الحاسبة بتقرا ibtkarHost من البرنامج (الحفظ بيبقى جوه بيانات ابتكار)
const html = calc.replace(tag, () => '<script>try{window.ibtkarHost=parent.qcHost||undefined}catch(e){}</script>\n<script>' + prices + '</script>');
const js = 'window.QC_HTML = ' + JSON.stringify(html).replace(/<\//g, '<\\/').replace(/<!--/g, '<\\!--') + ';';
const A = '/* QC_HTML:start */', B = '/* QC_HTML:end */';
const page = readFileSync(target, 'utf8');
const i = page.indexOf(A), j = page.indexOf(B);
if (i < 0 || j < i) throw new Error('draft/index.html: مش لاقي علامات QC_HTML');
writeFileSync(target, page.slice(0, i + A.length) + '\n' + js + '\n' + page.slice(j));
console.log('تمام: الحاسبة اتحطت في draft/index.html — الأسعار: ' + (/"updated":"([^"]+)"/.exec(prices) || [])[1]);
