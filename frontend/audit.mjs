import { chromium } from 'playwright';
import fs from 'fs';
const S = JSON.parse(fs.readFileSync('/tmp/audit.json','utf8'));
const b = await chromium.launch();
const ctx = await b.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:2, isMobile:true, hasTouch:true });
await ctx.addInitScript((s) => { localStorage.setItem('taktak_token', s.token); localStorage.setItem('taktak_refresh', s.refreshToken||''); localStorage.setItem('taktak_user', JSON.stringify(s.user)); }, S);
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', e => errs.push(String(e).slice(0,90)));
p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0,90)); });
await p.goto('https://taktak.vip/', { waitUntil:'domcontentloaded', timeout:90000 });
await p.waitForTimeout(6000);

const audit = () => p.evaluate(() => {
  const out = { overflowX: document.documentElement.scrollWidth - window.innerWidth, small: [], noName: [], noAlt: [] };
  const vis = (e) => { const r = e.getBoundingClientRect(); const st = getComputedStyle(e); return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none' && r.bottom > 0 && r.top < window.innerHeight; };
  const sel = 'button, a, [role="button"], input, select, textarea';
  for (const e of document.querySelectorAll(sel)) {
    if (!vis(e)) continue;
    const r = e.getBoundingClientRect();
    if (r.width < 44 || r.height < 44) {
      out.small.push({ tag: e.tagName.toLowerCase(), cls: (e.className || '').toString().slice(0,40), w: Math.round(r.width), h: Math.round(r.height), txt: (e.innerText||'').trim().slice(0,18) });
    }
    const name = (e.getAttribute('aria-label') || e.getAttribute('title') || (e.innerText||'').trim() || e.getAttribute('placeholder') || '');
    if (!name) out.noName.push({ tag: e.tagName.toLowerCase(), cls: (e.className||'').toString().slice(0,40) });
  }
  for (const img of document.querySelectorAll('img')) {
    if (vis(img) && !img.getAttribute('alt')) out.noAlt.push((img.currentSrc||'').slice(-40));
  }
  return out;
});

const screens = [];
async function shot(name, extra) {
  await p.waitForTimeout(1800);
  const a = await audit();
  screens.push({ name, ...a });
  await p.screenshot({ path: `/tmp/audit-${name}.png` });
}
await shot('inicio');
const tabs = [['Juegos','poker'], ['Bandeja','messages'], ['Perfil','perfil']];
for (const [label, id] of tabs) {
  const btn = p.locator('.tabbar-btn').filter({ hasText: label }).first();
  if (await btn.count()) { await btn.click(); await shot(id); }
}
// Explorar desde barra superior
const explore = p.locator('header button, .topbar button').filter({ has: p.locator('svg') });
console.log('cabecera botones:', await explore.count());
for (const s of screens) {
  console.log(`\n== ${s.name} | overflowX ${s.overflowX} | pequeños ${s.small.length} | sin nombre ${s.noName.length} | img sin alt ${s.noAlt.length}`);
  const seen = new Set();
  for (const x of s.small) { const k = x.cls + x.w + x.h; if (!seen.has(k)) { seen.add(k); console.log('  pequeño', x.w+'x'+x.h, x.tag, '.'+x.cls, JSON.stringify(x.txt)); } }
  for (const x of s.noName.slice(0,6)) console.log('  sin nombre', x.tag, '.'+x.cls);
}
console.log('\nerrores:', JSON.stringify([...new Set(errs)].slice(0,5)));
await b.close();
