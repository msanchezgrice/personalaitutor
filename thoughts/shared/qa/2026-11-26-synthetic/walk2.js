// Scenario runner for production QA of the career map funnel.
// Usage: node walk2.js <desktop|mobile>
// Reads <profile>/scenarios.json:
//   [{ "name": "designer-paste", "mode": "paste" | "describe" | "upload" | "hero",
//      "file": "fixtures/<file>",            // text file for paste/describe/hero; .pdf/.docx/.txt for upload
//      "expect": "map" | "refusal" }]
// For each scenario it drives the real UI, records what happened, saves screenshots,
// and for a finished map checks every quote against the input text.
// One video of the whole session is recorded. Nothing is emailed, no account is made.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.env.QA_BASE || 'https://www.myaiskilltutor.com';
const profile = process.argv[2] === 'mobile' ? 'mobile' : 'desktop';
const ROOT = __dirname;
const OUT = path.join(ROOT, profile);
const SHOTS = path.join(OUT, 'shots');
const VIDEO = path.join(OUT, 'video-raw');
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(VIDEO, { recursive: true });
const viewport = profile === 'mobile' ? { width: 390, height: 844 } : { width: 1440, height: 900 };
const scenarios = JSON.parse(fs.readFileSync(path.join(OUT, 'scenarios.json'), 'utf8'));

let n = 0;
let page;
const results = [];
const norm = (s) => s.toLowerCase().replace(/[‘’‚‛]/g, "'").replace(/[“”„‟]/g, '"').replace(/[‐-―]/g, '-').replace(/\s+/g, ' ').trim();

async function shot(name, full = false) {
  n += 1;
  const file = `${String(n).padStart(2, '0')}-${name}.png`;
  await page.screenshot({ path: path.join(SHOTS, file), fullPage: full }).catch(() => {});
  return file;
}
const save = () => fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ base: BASE, profile, viewport, results }, null, 2));

async function slowScroll() {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += Math.round(viewport.height * 0.8)) {
    await page.evaluate((top) => window.scrollTo({ top, behavior: 'smooth' }), y);
    await page.waitForTimeout(600);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
}

async function extractedTextFor(file) {
  // What the site itself extracts from an uploaded file is what the quotes must match.
  return page.locator('[data-testid="career-map-text"]').inputValue();
}

async function runScenario(s) {
  const r = { name: s.name, mode: s.mode, file: s.file, expect: s.expect, outcome: null, shots: [], notes: [] };
  const started = Date.now();
  try {
    const abs = path.join(ROOT, s.file);
    let inputText = /\.(pdf|docx)$/i.test(s.file) ? null : fs.readFileSync(abs, 'utf8');
    if (s.mode === 'hero') {
      await page.goto(BASE + '/', { waitUntil: 'load' });
      await page.waitForTimeout(1500);
      await page.locator('#hero-background').fill(inputText);
      r.shots.push(await shot(s.name + '-hero-filled'));
      await page.locator('[data-testid="cta-map-career-hero"]').click();
    } else {
      await page.goto(BASE + (s.mode === 'upload' ? '/map?upload=1' : '/map'), { waitUntil: 'load' });
      await page.waitForTimeout(1500);
      if (s.mode === 'upload') {
        await page.locator('[data-testid="career-map-file"]').setInputFiles(abs);
        await page.locator('[data-testid="career-map-text"]').waitFor({ state: 'visible', timeout: 45000 });
        await page.waitForTimeout(1200);
        inputText = await extractedTextFor(s.file);
        fs.writeFileSync(path.join(OUT, s.name + '-extracted.txt'), inputText);
        r.notes.push(`upload extracted ${inputText.length} characters`);
        r.shots.push(await shot(s.name + '-upload-extracted'));
      } else {
        if (s.mode === 'describe') {
          // The mode switch is a radio group, not buttons. The old button
          // lookup found nothing, so "describe" scenarios were sent as paste.
          await page.locator('label[for="career-map-mode-describe"]').click();
          if (!(await page.locator('[data-testid="career-map-mode-describe"]').isChecked())) throw new Error('describe tab not selected');
          await page.waitForTimeout(400);
        }
        await page.locator('[data-testid="career-map-text"]').fill(inputText);
        r.shots.push(await shot(s.name + '-filled'));
      }
      await page.locator('[data-testid="career-map-submit"]').click();
    }
    await page.waitForTimeout(2500);
    r.shots.push(await shot(s.name + '-working'));

    // Wait for a result page, or an error box, whichever comes first (up to 130 s).
    const deadline = Date.now() + 130000;
    let state = 'timeout';
    while (Date.now() < deadline) {
      if (/\/map\/[A-Za-z0-9_-]{8,}/.test(page.url())) { state = 'map'; break; }
      const err = page.locator('[data-testid="career-map-error"]').first();
      if (await err.count() && await err.isVisible().catch(() => false)) { state = 'error'; break; }
      await page.waitForTimeout(1000);
    }
    r.seconds = Math.round((Date.now() - started) / 1000);
    if (state === 'map') {
      await page.waitForTimeout(3000);
      const token = new URL(page.url()).pathname.split('/').pop();
      r.outcome = 'map';
      r.mapPath = '/map/' + token;
      r.shots.push(await shot(s.name + '-result-top'));
      r.shots.push(await shot(s.name + '-result-full', true));
      await slowScroll();
      const api = await page.request.get(`${BASE}/api/career-map/${token}`);
      const body = await api.json();
      const map = body.view && body.view.map;
      fs.writeFileSync(path.join(OUT, s.name + '-map.json'), JSON.stringify(body, null, 2));
      if (map) {
        r.previousTitle = map.person.previousTitle;
        r.displayName = map.person.displayName;
        r.newTitleId = map.primary.titleId;
        r.fit = map.primary.fit;
        r.summary = map.primary.summary;
        r.alternates = map.alternates.map((a) => a.titleId);
        r.translations = map.translations.map((t) => ({ evidence: t.evidence, now: t.now, quoteFoundInInput: norm(inputText).includes(norm(t.evidence)) }));
        r.allQuotesVerbatim = r.translations.every((t) => t.quoteFoundInInput);
        r.gaps = map.gaps;
        r.proofPlan = map.proofPlan;
        r.pageHasEmailForm = (await page.locator('[data-testid="career-map-email-form"]').count()) > 0;
        // What a person you share the link with sees: no owner cookie.
        const other = await page.context().browser().newContext({ viewport });
        const p2 = await other.newPage();
        const res2 = await p2.goto(BASE + r.mapPath, { waitUntil: 'load' });
        await p2.waitForTimeout(2000);
        r.visitorStatus = res2 ? res2.status() : 0;
        r.visitorSeesEmailForm = (await p2.locator('[data-testid="career-map-email-form"]').count()) > 0;
        const og = await p2.evaluate(() => (document.querySelector('meta[property="og:image"]') || {}).content || null);
        if (og) {
          const img = await other.request.get(og);
          r.ogImageStatus = img.status();
          if (img.ok()) { n += 1; const f = `${String(n).padStart(2, '0')}-${s.name}-og.png`; fs.writeFileSync(path.join(SHOTS, f), await img.body()); r.shots.push(f); }
        }
        await other.close();
      }
    } else if (state === 'error') {
      const box = page.locator('[data-testid="career-map-error"]').first();
      r.outcome = 'refusal';
      r.errorCode = await box.getAttribute('data-error-code');
      r.errorText = (await box.innerText()).replace(/\s+/g, ' ').slice(0, 400);
      r.textStillInBox = ((await page.locator('[data-testid="career-map-text"]').inputValue().catch(() => '')) || '').length;
      r.shots.push(await shot(s.name + '-error'));
    } else {
      r.outcome = 'timeout';
      r.shots.push(await shot(s.name + '-timeout'));
    }
  } catch (e) {
    r.outcome = 'script-error';
    r.notes.push(String(e && e.message ? e.message : e).slice(0, 300));
    r.shots.push(await shot(s.name + '-SCRIPT-ERROR'));
  }
  r.asExpected = r.outcome === s.expect;
  results.push(r);
  save();
  console.log(`${r.asExpected ? 'ok  ' : 'DIFF'} ${s.name}: expected ${s.expect}, got ${r.outcome}` + (r.newTitleId ? ` -> ${r.newTitleId} (${r.fit}), quotes verbatim: ${r.allQuotesVerbatim}` : '') + (r.errorCode ? ` [${r.errorCode}]` : '') + ` in ${r.seconds || '?'} s`);
}

async function regression() {
  const r = { name: 'regression', checks: [], shots: [] };
  const check = (label, ok, detail) => { r.checks.push({ label, ok: Boolean(ok), detail: detail === undefined ? null : String(detail).slice(0, 300) }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail !== undefined ? ' | ' + String(detail).slice(0, 140) : ''}`); };
  for (const [name, p] of [['home', '/'], ['map', '/map'], ['remapped', '/remapped'], ['example', '/u/maya-ortiz'], ['signup', '/sign-up?from=map'], ['privacy', '/privacy'], ['terms', '/terms'], ['assessment', '/assessment/'], ['learn', '/learn'], ['employers', '/employers']]) {
    const res = await page.goto(BASE + p, { waitUntil: 'load' }).catch(() => null);
    await page.waitForTimeout(2500);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth).catch(() => -1);
    const landed = new URL(page.url()).pathname;
    check(`page ${p} loads`, res && res.status() === 200 && !/sign-in/.test(landed), `status ${res ? res.status() : 0}, landed on ${landed}`);
    check(`page ${p} has no sideways scroll`, overflow <= 0, `overflow ${overflow}px`);
    r.shots.push(await shot('reg-' + name));
    r.shots.push(await shot('reg-' + name + '-full', true));
  }
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  const nav = await page.locator('.rm-nav a').evaluateAll((as) => as.filter((a) => getComputedStyle(a).display !== 'none').map((a) => a.textContent.trim()));
  check('header nav items', nav.length >= 5, nav.join(' | '));
  if (profile === 'mobile') check('phone header has a Log in link', nav.includes('Log in'), nav.join(' | '));
  const footer = await page.locator('.rm-footer a').evaluateAll((as) => as.map((a) => `${a.textContent.trim()} -> ${a.getAttribute('href')}`));
  check('footer links to privacy and terms', footer.some((f) => /privacy/i.test(f)) && footer.some((f) => /terms/i.test(f)), footer.join(' ; '));
  const play = page.locator('[data-testid="cta-play-film"]').first();
  await play.scrollIntoViewIfNeeded();
  await play.click();
  await page.waitForTimeout(4000);
  const v = await page.evaluate(() => { const el = document.querySelector('video'); return el ? { paused: el.paused, t: el.currentTime } : null; });
  check('launch film plays', v && !v.paused && v.t > 0.5, JSON.stringify(v));
  await page.evaluate(() => document.querySelector('video') && document.querySelector('video').pause());
  for (const p of ['/dashboard', '/dashboard/proof', '/dashboard/map']) {
    await page.goto(BASE + p, { waitUntil: 'load' }).catch(() => {});
    await page.waitForTimeout(2000);
    check(`${p} signed out goes to sign-in`, /sign-in|sign-up/.test(new URL(page.url()).pathname), new URL(page.url()).pathname);
  }
  for (const p of ['/api/build-log', '/api/voice-models', '/api/proof/site']) {
    const res = await page.request.get(BASE + p, { headers: { 'x-user-id': 'spoofed' } });
    check(`${p} refuses a signed-out request`, res.status() >= 400, res.status());
  }
  const bad = await page.request.post(BASE + '/api/career-map/not-a-real-token-123456/email', { data: { email: 'nobody@example.com' } });
  check('email on an unknown map is refused', bad.status() === 404 || bad.status() === 403, bad.status());
  const res404 = await page.goto(BASE + '/map/zzzzzzzzzzzzzzzzzzzzzzzz', { waitUntil: 'load' });
  check('unknown map shows not-found', res404 && res404.status() === 404, res404 ? res404.status() : 0);
  r.shots.push(await shot('reg-map-404'));
  for (const p of ['/robots.txt', '/sitemap.xml', '/llms.txt']) {
    const res = await page.request.get(BASE + p);
    check(`${p} is served`, res.status() === 200, res.status());
  }
  results.push(r);
  save();
}

(async () => {
  const browser = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined });
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: profile === 'mobile', hasTouch: profile === 'mobile', recordVideo: { dir: VIDEO, size: viewport } });
  page = await context.newPage();
  for (const s of scenarios) await runScenario(s);
  await regression();
  await context.close();
  await browser.close();
  console.log('\nDONE. results.json written. Raw video in', VIDEO);
})();
