const { chromium } = require('playwright');
const fs = require('fs');
const BASE = 'https://www.myaiskilltutor.com';
const FIX = '/home/claude/personalaitutor/thoughts/shared/qa/2026-11-26-synthetic/fixtures';
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined;
const out = {};
function track(page, bag) {
  page.on('request', (r) => {
    const u = r.url();
    if (/facebook\.com\/tr|connect\.facebook\.net|googleadservices|doubleclick|google\.com\/pagead|googletagmanager/.test(u)) {
      const url = new URL(u);
      bag.push({ host: url.host, ev: url.searchParams.get('ev'), dl: url.searchParams.get('dl'), cn: url.searchParams.get('cd[content_name]'), eid: url.searchParams.get('eid') });
    }
  });
}
(async () => {
  const browser = await chromium.launch({ proxy });
  // 1. pages
  { const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }); const p = await ctx.newPage(); const tags = []; track(p, tags);
    const r = await p.goto(BASE + '/', { waitUntil: 'load' }); await p.waitForTimeout(4000);
    out.home = { status: r.status(), footer: await p.locator('.rm-footer a').evaluateAll((as) => as.map((a) => [a.textContent.trim(), a.getAttribute('href')])), tags: tags.filter((t) => t.ev).map((t) => t.ev + (t.cn ? ':' + t.cn : '')) };
    await p.screenshot({ path: 'prod-home.png' });
    for (const path of ['/privacy', '/terms']) {
      const rr = await p.goto(BASE + path, { waitUntil: 'load' });
      const text = await p.locator('main').innerText();
      out[path] = { status: rr.status(), h1: await p.locator('h1').first().innerText(), words: text.split(/\s+/).length, updated: (text.match(/Last updated[^\n]*/i) || [null])[0], enrichment: /EnformionGO/.test(text), anchor: await p.locator('#contact-enrichment').count(), ownerName: /sanchez|grice/i.test(text), price: (text.match(/\$49\.99[^.\n]*/) || [null])[0] };
      await p.screenshot({ path: 'prod' + path.replace('/', '-') + '.png', fullPage: true });
    }
    for (const a of ['/ads/2026-12/career-map-a.png', '/ads/2026-12/career-map-b.png', '/ads/2026-12/career-map-c.png', '/video/the-missing-map-720p.mp4', '/video/the-missing-map-poster.jpg']) {
      const h = await ctx.request.head(BASE + a); out[a] = h.status() + ' ' + h.headers()['content-type'];
    }
    await ctx.close(); }
  // 2. UI flow with pixel capture: recipe refused, then a real resume
  { const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, recordVideo: { dir: 'video-raw', size: { width: 1280, height: 900 } } }); const p = await ctx.newPage(); const tags = []; track(p, tags);
    const api = []; p.on('response', async (r) => { if (r.url().includes('/api/career-map') && r.request().method() === 'POST') api.push([r.status(), (await r.text().catch(() => '')).slice(0, 220)]); });
    await p.goto(BASE + '/map?utm_source=facebook&utm_medium=paid_social&utm_campaign=career_map_test&utm_content=qa', { waitUntil: 'load' }); await p.waitForTimeout(1500);
    await p.locator('[data-testid="career-map-text"]').fill(fs.readFileSync(FIX + '/m-recipe.txt', 'utf8'));
    await p.locator('[data-testid="career-map-submit"]').click();
    await p.locator('[data-testid="career-map-error"]').waitFor({ timeout: 60000 }).catch(() => {});
    out.recipe = { api: api.slice(), error: await p.locator('[data-testid="career-map-error"]').innerText().catch(() => null), url: p.url() };
    await p.screenshot({ path: 'prod-recipe-refused.png' });
    await p.locator('[data-testid="career-map-text"]').fill(fs.readFileSync(FIX + '/d-recruiter.txt', 'utf8'));
    const before = tags.length;
    await p.locator('[data-testid="career-map-submit"]').click();
    await p.waitForURL(/\/map\/[A-Za-z0-9_-]{8,}/, { timeout: 90000 }).catch(() => {});
    await p.waitForTimeout(5000);
    const text = await p.locator('main').innerText().catch(() => '');
    out.resume = { url: p.url().replace(/\/map\/.+/, '/map/{token}'), api: api.slice(1).map((a) => a[0]), heading: (text.match(/Your new title:[^\n]*/) || [null])[0], becomes: /Becomes/.test(text), source: (text.match(/drawn from[^\n]*/) || [null])[0], emailCopy: (text.match(/We may also look up[^\n]*/) || [null])[0], privacyLink: await p.locator('a[href="/privacy#contact-enrichment"]').count() };
    out.resume.tagsAfterSubmit = tags.slice(before).filter((t) => t.ev).map((t) => ({ ev: t.ev, cn: t.cn, hasEventId: !!t.eid, dlHasToken: /\/map\/[A-Za-z0-9_-]{8,}/.test(t.dl || '') }));
    out.allTags = [...new Set(tags.map((t) => t.host + (t.ev ? ' ' + t.ev : '')))];
    await p.screenshot({ path: 'prod-map-result.png', fullPage: true });
    out.mapPath = new URL(p.url()).pathname;
    await ctx.close(); }
  // 3. GPC visitor: no ad tags
  { const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'Sec-GPC': '1' } }); await ctx.addInitScript(() => { Object.defineProperty(navigator, 'globalPrivacyControl', { get: () => true }); });
    const p = await ctx.newPage(); const tags = []; track(p, tags);
    await p.goto(BASE + '/', { waitUntil: 'load' }); await p.waitForTimeout(4000);
    out.gpc = { adRequests: tags.length, hosts: [...new Set(tags.map((t) => t.host))] };
    await ctx.close(); }
  // 4. phone
  { const { devices } = require('playwright'); const ctx = await browser.newContext({ ...devices['iPhone 14'] }); const p = await ctx.newPage();
    await p.goto(BASE + '/', { waitUntil: 'load' }); await p.waitForTimeout(2500); await p.screenshot({ path: 'prod-home-phone.png' });
    out.phone = { hScroll: await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1) };
    await p.goto(BASE + '/privacy', { waitUntil: 'load' }); await p.screenshot({ path: 'prod-privacy-phone.png' });
    out.phone.privacyHScroll = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    await ctx.close(); }
  console.log(JSON.stringify(out, null, 1));
  fs.writeFileSync('prod-check.json', JSON.stringify(out, null, 2));
  await browser.close();
})();
