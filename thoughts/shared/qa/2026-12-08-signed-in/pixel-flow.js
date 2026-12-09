const { chromium } = require('playwright');
const fs = require('fs');
const FIX = '/home/claude/personalaitutor/thoughts/shared/qa/2026-11-26-synthetic/fixtures';
(async () => {
  const browser = await chromium.launch({ proxy: { server: process.env.HTTPS_PROXY }, args: ['--disable-blink-features=AutomationControlled'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' });
  const p = await ctx.newPage();
  const net = []; const calls = [];
  p.on('request', (r) => { const u = r.url(); if (/facebook\.com\/(tr|privacy_sandbox)/.test(u)) { const q = new URL(u).searchParams; let ev = q.get('ev'), cn = q.get('cd[content_name]'), eid = q.get('eid'), dl = q.get('dl'); const pd = r.postData(); if (pd && !ev) { const m = new URLSearchParams(pd); ev = m.get('ev'); cn = m.get('cd[content_name]'); eid = m.get('eid'); dl = m.get('dl'); } net.push({ method: r.method(), ev, cn, hasEid: !!eid, dl: (dl || '').replace(/\/map\/[A-Za-z0-9_-]{8,}/, '/map/{TOKEN-LEAKED}') }); } });
  await p.exposeFunction('__rec', (a) => calls.push(a));
  await p.addInitScript(() => { let real; Object.defineProperty(window, 'fbq', { configurable: true, get() { return real; }, set(v) { const orig = v; const w = function () { try { window.__rec(JSON.stringify([...arguments]).slice(0, 300)); } catch (e) {} return orig.apply(this, arguments); }; Object.keys(orig).forEach((k) => { w[k] = orig[k]; }); w.callMethod = undefined; real = new Proxy(orig, { apply(t, th, args) { try { window.__rec(JSON.stringify(args).slice(0, 300)); } catch (e) {} return Reflect.apply(t, th, args); } }); } }); });
  await p.goto('https://www.myaiskilltutor.com/?utm_source=facebook&utm_medium=paid_social&utm_campaign=career_map_test&utm_content=qa', { waitUntil: 'load' }); await p.waitForTimeout(4000);
  await p.goto('https://www.myaiskilltutor.com/map', { waitUntil: 'load' }); await p.waitForTimeout(2000);
  await p.locator('[data-testid="career-map-text"]').fill(fs.readFileSync(FIX + '/d-designer.txt', 'utf8'));
  await p.locator('[data-testid="career-map-submit"]').click();
  await p.waitForURL(/\/map\/[A-Za-z0-9_-]{8,}/, { timeout: 90000 }); await p.waitForTimeout(6000);
  console.log(JSON.stringify({ webdriver: await p.evaluate(() => navigator.webdriver), calls: calls.map((c) => c.replace(/\/map\/[A-Za-z0-9_-]{8,}/, '/map/{TOKEN-LEAKED}')), net }, null, 1));
  await browser.close();
})();
