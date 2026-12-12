/**
 * Proof Sandbox — safe single-file mini-apps / proof websites.
 *
 * A learner's sandbox app is ONE self-contained HTML fragment (markup + <style> + inline <script>).
 * It is only ever rendered inside `<iframe sandbox="allow-scripts" srcDoc=...>` (no allow-same-origin,
 * so it gets an opaque origin: no cookies, no storage, no parent DOM) wrapped in a strict CSP.
 *
 * Defence in depth, in this order:
 *   1. iframe sandbox — opaque origin, no top navigation, no popups, no forms, no downloads.
 *   2. CSP meta (first thing in <head>) — `default-src 'none'` blocks fetch/XHR/WebSocket/external
 *      scripts/styles/fonts/frames; only inline script + style + data: images are allowed.
 *   3. `sanitizeSandboxHtml` strips dangerous tags and URL-bearing attributes.
 *   4. `validateSandboxHtml` rejects exfiltration-shaped script (fetch, XHR, beacons, cookies,
 *      storage, parent/top access, navigation, eval, dynamic script injection ...). The denylist is
 *      best-effort; layers 1 and 2 are the real wall.
 *
 * This module is pure (no server-only / no React) so the studio, the preview frame and the API route
 * can all import it.
 */

export type SandboxTheme = "light" | "dark" | "forest" | "amber";
export type SandboxTemplateId = "roi-calculator" | "ops-triage-dashboard" | "case-review-audit";

export const SANDBOX_THEMES: ReadonlyArray<{ id: SandboxTheme; label: string }> = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "forest", label: "Forest" },
  { id: "amber", label: "Amber" },
];

export type SandboxApp = {
  /** Which starter this app came from. `custom` once the code was generated or edited freely. */
  templateId: SandboxTemplateId | "custom";
  title: string;
  theme: SandboxTheme;
  /** Self-contained HTML fragment: markup + <style> + inline <script>. No document wrapper. */
  html: string;
  /** What the learner asked for (optional, for remixing). */
  prompt?: string;
  /** Target AI-era role (optional). */
  role?: string;
  updatedAt?: string;
};

/** Everything the preview frame needs to render. `SandboxApp` satisfies it. */
export type SandboxRenderable = Pick<SandboxApp, "title" | "theme" | "html">;

export const SANDBOX_IFRAME_SANDBOX = "allow-scripts";
export const SANDBOX_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none';";
export const SANDBOX_MAX_BYTES = 60_000;
export const SANDBOX_TITLE_MAX = 100;
export const SANDBOX_HEIGHT_MESSAGE = "mast-sandbox-height";

export function isSandboxTheme(value: unknown): value is SandboxTheme {
  return value === "light" || value === "dark" || value === "forest" || value === "amber";
}

export function escapeSandboxText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/* ------------------------------------------------------------------ */
/* Sanitizer + validator                                               */
/* ------------------------------------------------------------------ */

const URL_ATTRS = ["src", "href", "action", "formaction", "poster", "srcset", "xlink:href", "srcdoc", "data", "ping", "background"];
const TAG_RE = /<[a-zA-Z](?:"[^"]*"|'[^']*'|[^>"'])*>/g;
const ATTR_RE = new RegExp(`(?<=[\\s/"'])(${URL_ATTRS.map((a) => a.replace(":", "\\:")).join("|")})\\s*=\\s*("[^"]*"|'[^']*'|[^\\s>]+)`, "gi");

function attrValueIsSafe(name: string, rawValue: string): boolean {
  const value = rawValue.replace(/^["']|["']$/g, "").trim().toLowerCase();
  const attr = name.toLowerCase();
  if (attr === "href" || attr === "xlink:href") return value.startsWith("#");
  if (attr === "src") return /^data:image\/(png|jpeg|jpg|gif|webp|svg\+xml);/.test(value);
  return false;
}

/** Pairs of [label, pattern] checked against script text (inline <script> bodies + on* handlers). */
const SCRIPT_RULES: ReadonlyArray<[label: string, pattern: RegExp, ignoreStrings?: boolean]> = [
  ["network access (fetch)", /\bfetch\s*\(/],
  ["network access (XMLHttpRequest)", /\bXMLHttpRequest\b/],
  ["network access (WebSocket)", /\bWebSocket\b/],
  ["network access (EventSource)", /\bEventSource\b/],
  ["network access (sendBeacon)", /\bsendBeacon\b/],
  ["network access (importScripts / import())", /\bimportScripts\b|\bimport\s*\(/],
  ["workers", /\bnew\s+(?:Shared)?Worker\b|\bserviceWorker\b/],
  ["eval / Function constructor", /\beval\s*\(|\bnew\s+Function\b|\bFunction\s*\(/],
  ["cookie access", /\bdocument\s*\.\s*cookie\b/],
  ["storage access", /\b(?:local|session)Storage\b|\bindexedDB\b|\bcaches\b/],
  ["parent / top access", /\b(?:window|self|globalThis)\s*\.\s*(?:top|parent|opener|frames)\b|\b(?:top|parent|opener)\s*(?:\.|\[)/, true],
  ["computed access to window / document", /\b(?:window|self|globalThis|document|top|parent|frames)\s*\[/],
  ["constructor tricks / string timers", /\bconstructor\s*\.\s*constructor\b|\[\s*["']constructor["']\s*\]|\b(?:setTimeout|setInterval)\s*\(\s*["'`]/],
  ["postMessage", /\bpostMessage\b/],
  ["navigation", /\b(?:window|document|self|top|parent)\s*\.\s*location\b|\blocation\s*(?:\.\s*(?:href|assign|replace|reload)|=(?!=))|\bwindow\s*\.\s*open\b|\bhistory\s*\.\s*(?:push|replace)State\b/, true],
  ["document.write / domain", /\bdocument\s*\.\s*(?:write|writeln|domain)\b/],
  ["dynamic element injection", /createElement(?:NS)?\s*\(\s*["'`](?:script|iframe|frame|link|meta|embed|object|base|form)["'`]/],
  ["device / clipboard APIs", /\bnavigator\s*\.\s*(?:clipboard|geolocation|mediaDevices|sendBeacon|share|credentials)\b|\bNotification\b/],
];


/** Applies `fn` to markup only; <script>/<style> bodies are passed through untouched. */
function mapMarkup(html: string, fn: (markup: string) => string): string {
  let out = "";
  let last = 0;
  const raw = /(<(script|style)\b[^>]*>)([\s\S]*?)(<\/\2\b[^>]*>)/gi;
  for (const m of html.matchAll(raw)) {
    const start = m.index ?? 0;
    out += fn(html.slice(last, start)) + fn(m[1] ?? "") + (m[3] ?? "") + (m[4] ?? "");
    last = start + m[0].length;
  }
  return out + fn(html.slice(last));
}

function markupOnly(html: string): string {
  const parts: string[] = [];
  mapMarkup(html, (markup) => {
    parts.push(markup);
    return markup;
  });
  return parts.join("\n");
}

function collectScriptText(html: string): string {
  const parts: string[] = [];
  for (const match of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi)) parts.push(match[1] ?? "");
  for (const match of html.matchAll(/\son[a-z]+\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) parts.push(match[1] ?? match[2] ?? "");
  return parts.join("\n;\n");
}

export type SandboxSanitizeResult = { html: string; removed: string[] };

/** Strips dangerous tags/attributes and the document wrapper. Always returns a fragment. */
export function sanitizeSandboxHtml(input: string): SandboxSanitizeResult {
  const removed: string[] = [];
  let html = String(input ?? "").replace(/\0/g, "");

  html = html.replace(/<!--[\s\S]*?-->/g, "");
  html = html.replace(/<title\b[^>]*>[\s\S]*?<\/title\s*>/gi, "");
  html = html.replace(/<!doctype[^>]*>/gi, "").replace(/<\/?(?:html|head|body)\b[^>]*>/gi, "");

  html = html.replace(/<script\b[^>]*\bsrc\s*=[^>]*>[\s\S]*?<\/script\b[^>]*>/gi, () => {
    removed.push("external <script src>");
    return "";
  });
  html = mapMarkup(html, (markup) => {
    markup = markup.replace(/<(iframe|object|applet|frameset|noembed)\b[\s\S]*?<\/\1\s*>/gi, (m, tag: string) => {
      removed.push(`<${tag.toLowerCase()}>`);
      return "";
    });
    markup = markup.replace(/<\/?(meta|base|link|iframe|frame|frameset|object|embed|applet|portal|param|source|track|audio|video)\b[^>]*>/gi, (m, tag: string) => {
      removed.push(`<${tag.toLowerCase()}>`);
      return "";
    });
    markup = markup.replace(TAG_RE, (tag) =>
      tag.replace(ATTR_RE, (full, name: string, value: string) => {
        if (attrValueIsSafe(name, value)) return full;
        removed.push(`${name.toLowerCase()}= attribute`);
        return "";
      }),
    );
    return markup;
  });
  html = html.replace(/@import\b[^;{}]*;?/gi, () => {
    removed.push("@import");
    return "";
  });
  html = html.replace(/url\(\s*(["']?)(?!data:image\/|#)[^)]*\)/gi, () => {
    removed.push("external url()");
    return "none";
  });

  return { html: html.trim(), removed: Array.from(new Set(removed)) };
}

export type SandboxValidation = { ok: boolean; issues: string[]; sizeBytes: number };

export function validateSandboxHtml(html: unknown): SandboxValidation {
  if (typeof html !== "string" || !html.trim()) {
    return { ok: false, issues: ["The app is empty."], sizeBytes: 0 };
  }
  const issues: string[] = [];
  const sizeBytes = new TextEncoder().encode(html).length;
  if (sizeBytes > SANDBOX_MAX_BYTES) {
    issues.push(`The app is ${Math.round(sizeBytes / 1000)}KB; the limit is ${Math.round(SANDBOX_MAX_BYTES / 1000)}KB.`);
  }

  // Structural checks — these must already be gone after sanitizing.
  const withoutComments = html.replace(/<!--[\s\S]*?-->/g, "");
  const markup = markupOnly(withoutComments);
  if (/<\/?(meta|base|link|iframe|frame|frameset|object|embed|applet|portal|audio|video)\b/i.test(markup)) {
    issues.push("Embedded frames, media, <meta>, <base> and <link> tags are not allowed.");
  }
  if (/<script\b[^>]*\bsrc\s*=/i.test(markup)) issues.push("External scripts are not allowed — keep all code inline.");
  if (/@import\b/i.test(withoutComments)) issues.push("CSS @import is not allowed.");
  if (/url\(\s*["']?(?!data:image\/|#)/i.test(withoutComments)) issues.push("External url() references are not allowed (data: images only).");
  if (/javascript\s*:/i.test(markup) || /data\s*:\s*text\/html/i.test(markup)) {
    issues.push("javascript: and data:text/html URLs are not allowed.");
  }
  attrCheck: for (const tag of markup.matchAll(TAG_RE)) {
    for (const match of tag[0].matchAll(new RegExp(ATTR_RE.source, "gi"))) {
      if (!attrValueIsSafe(match[1] ?? "", match[2] ?? "")) {
        issues.push(`The ${(match[1] ?? "").toLowerCase()} attribute may only point to #anchors or data: images.`);
        break attrCheck;
      }
    }
  }

  const scriptText = collectScriptText(withoutComments);
  const scriptWithoutStrings = scriptText.replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""');
  for (const [label, pattern, ignoreStrings] of SCRIPT_RULES) {
    if (pattern.test(ignoreStrings ? scriptWithoutStrings : scriptText)) issues.push(`Blocked: ${label}.`);
  }

  return { ok: issues.length === 0, issues: Array.from(new Set(issues)), sizeBytes };
}

/* ------------------------------------------------------------------ */
/* Document builder                                                    */
/* ------------------------------------------------------------------ */

const BASE_CSS = `
*,*::before,*::after{box-sizing:border-box}
:root{--bg:#f6f8ff;--card:#ffffff;--fg:#13172b;--muted:#4a5268;--line:#dce1ef;--accent:#2245e8;--accent-fg:#ffffff;--soft:#e8eeff;--danger:#b3261e;--warn:#9a6700;--ok:#2245e8;--radius:10px}
[data-theme="dark"]{--bg:#151931;--card:#222943;--fg:#f1f4ff;--muted:#bdc7e4;--line:#414b71;--accent:#aabaFF;--accent-fg:#10142b;--soft:#2c3456;--danger:#ff8a80;--warn:#f2c14e;--ok:#aabaFF}
[data-theme="forest"]{--bg:#e9efe6;--card:#f8fbf5;--fg:#12261a;--muted:#4c6355;--line:#c6d4c3;--accent:#1f5f3a;--accent-fg:#ffffff;--soft:#d8e6d4;--danger:#a4271e;--warn:#8a5a00;--ok:#1f5f3a}
[data-theme="amber"]{--bg:#fbf5e8;--card:#fffdf7;--fg:#2a2112;--muted:#6f6249;--line:#e6dbc0;--accent:#a35a00;--accent-fg:#ffffff;--soft:#f6e8c8;--danger:#a4271e;--warn:#8a5a00;--ok:#2f6b2f}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.wrap{max-width:980px;margin:0 auto;padding:20px 16px 28px}
h1{font-size:clamp(1.35rem,4.5vw,1.9rem);line-height:1.15;margin:0 0 6px;letter-spacing:-.01em}
h2{font-size:1.05rem;margin:0 0 10px}
h3{font-size:.95rem;margin:0 0 6px}
p{margin:0 0 10px}
.eyebrow{font-size:.74rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--accent);margin:0 0 6px}
.sub,.muted{color:var(--muted)}
.small{font-size:.82rem}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);padding:16px}
.grid{display:grid;gap:14px;grid-template-columns:minmax(0,1fr) minmax(0,1fr);margin-top:16px}
@media (max-width:640px){.grid{grid-template-columns:minmax(0,1fr)}.wrap{padding:14px 12px 22px}}
label{display:block;font-size:.84rem;font-weight:600;margin:0 0 4px}
input,select,textarea{width:100%;font:inherit;color:var(--fg);background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:9px 10px;min-height:40px}
input[type=range]{padding:0;min-height:28px;accent-color:var(--accent)}
input:focus,select:focus,textarea:focus,button:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
button{font:inherit;font-weight:600;cursor:pointer;color:var(--accent-fg);background:var(--accent);border:0;border-radius:8px;padding:9px 14px;min-height:40px}
button.ghost{background:transparent;color:var(--fg);border:1px solid var(--line)}
button.ghost[aria-pressed="true"],button.ghost[aria-selected="true"]{background:var(--soft);border-color:var(--accent);color:var(--fg)}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.field{margin-bottom:12px}
.pill{display:inline-block;font-size:.74rem;font-weight:700;border-radius:999px;padding:2px 9px;background:var(--soft);color:var(--fg);border:1px solid var(--line)}
.pill.bad{color:var(--danger);border-color:var(--danger)}
.pill.warn{color:var(--warn);border-color:var(--warn)}
.pill.good{color:var(--ok);border-color:var(--ok)}
.stat{padding:12px;border:1px solid var(--line);border-radius:8px;background:var(--bg)}
.stat b{display:block;font-size:1.35rem;line-height:1.2}
.stats{display:grid;gap:10px;grid-template-columns:repeat(2,minmax(0,1fr))}
.bar{height:12px;border-radius:6px;background:var(--soft);overflow:hidden}
.bar>i{display:block;height:100%;background:var(--accent);width:0;transition:width .25s}
table{width:100%;border-collapse:collapse;font-size:.88rem}
th,td{text-align:left;padding:8px 6px;border-bottom:1px solid var(--line);vertical-align:top}
.scroll{overflow-x:auto}
ul.clean{list-style:none;margin:0;padding:0}
`;

const RESIZER = `(function(){function s(){try{var h=Math.ceil(document.body.getBoundingClientRect().height);parent.postMessage({type:"${SANDBOX_HEIGHT_MESSAGE}",height:h},"*")}catch(e){}}addEventListener("load",s);addEventListener("resize",s);if(window.ResizeObserver){new ResizeObserver(s).observe(document.body)}setTimeout(s,120);setTimeout(s,600)})();`;

export type SandboxDocumentResult =
  | { ok: true; document: string; html: string; removed: string[] }
  | { ok: false; issues: string[]; removed: string[] };

/** Sanitize → validate → wrap in the CSP'd document. Never throws. */
export function prepareSandboxDocument(app: SandboxRenderable & { autoHeight?: boolean }): SandboxDocumentResult {
  const sanitized = sanitizeSandboxHtml(app.html);
  const validation = validateSandboxHtml(sanitized.html);
  if (!validation.ok) return { ok: false, issues: validation.issues, removed: sanitized.removed };
  const theme = isSandboxTheme(app.theme) ? app.theme : "light";
  const title = escapeSandboxText((app.title || "Proof app").slice(0, SANDBOX_TITLE_MAX));
  const document = [
    "<!doctype html>",
    `<html lang="en" data-theme="${theme}">`,
    "<head>",
    '<meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${SANDBOX_CSP}">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="referrer" content="no-referrer">',
    `<title>${title}</title>`,
    `<style>${BASE_CSS}</style>`,
    "</head>",
    "<body>",
    sanitized.html,
    app.autoHeight === false ? "" : `<script>${RESIZER}</script>`,
    "</body>",
    "</html>",
  ].join("\n");
  return { ok: true, document, html: sanitized.html, removed: sanitized.removed };
}

/** Validates an untrusted stored/posted app. Returns a sanitized, bounded copy or null. */
export function normalizeSandboxApp(raw: unknown): SandboxApp | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.html !== "string") return null;
  const sanitized = sanitizeSandboxHtml(obj.html);
  if (!validateSandboxHtml(sanitized.html).ok) return null;
  const templateId = isSandboxTemplateId(obj.templateId) ? obj.templateId : "custom";
  const title = typeof obj.title === "string" && obj.title.trim() ? obj.title.trim().slice(0, SANDBOX_TITLE_MAX) : "Interactive proof";
  return {
    templateId,
    title,
    theme: isSandboxTheme(obj.theme) ? obj.theme : "light",
    html: sanitized.html,
    ...(typeof obj.prompt === "string" && obj.prompt.trim() ? { prompt: obj.prompt.trim().slice(0, 800) } : {}),
    ...(typeof obj.role === "string" && obj.role.trim() ? { role: obj.role.trim().slice(0, 120) } : {}),
    ...(typeof obj.updatedAt === "string" ? { updatedAt: obj.updatedAt.slice(0, 40) } : {}),
  };
}

/* ------------------------------------------------------------------ */
/* Starter templates                                                   */
/* ------------------------------------------------------------------ */

const ROI_HTML = String.raw`<style>
.out-big{font-size:2rem;font-weight:800;line-height:1.1}
.chart{display:grid;gap:8px;margin:12px 0}
.chart .lbl{display:flex;justify-content:space-between;font-size:.82rem;color:var(--muted)}
.scn button{flex:1 1 auto}
</style>
<main class="wrap">
  <p class="eyebrow">Interactive proof &middot; try it</p>
  <h1>__TITLE__</h1>
  <p class="sub">__SUBTITLE__</p>
  <div class="row scn" role="group" aria-label="Scenarios" style="margin-top:12px">
    <button class="ghost" type="button" data-s="30">Conservative</button>
    <button class="ghost" type="button" data-s="55" aria-pressed="true">Expected</button>
    <button class="ghost" type="button" data-s="80">Optimistic</button>
  </div>
  <section class="grid">
    <div class="card">
      <h2>Your workflow</h2>
      <div class="field"><label for="n">Times it runs per week</label><input id="n" type="number" min="0" value="120"></div>
      <div class="field"><label for="m">Minutes per run, done by hand</label><input id="m" type="number" min="0" value="12"></div>
      <div class="field"><label for="r">Fully loaded cost per hour ($)</label><input id="r" type="number" min="0" value="38"></div>
      <div class="field"><label for="a">Share the AI workflow handles: <b id="av">55</b>%</label><input id="a" type="range" min="0" max="100" value="55"></div>
      <div class="field"><label for="t">AI tool cost per month ($)</label><input id="t" type="number" min="0" value="60"></div>
      <div class="field"><label for="s">One-time setup (hours)</label><input id="s" type="number" min="0" value="16"></div>
    </div>
    <div class="card">
      <h2>What it is worth</h2>
      <p class="muted small" style="margin-bottom:2px">Net value per year, after tool cost and setup</p>
      <div class="out-big" id="annual">-</div>
      <div class="chart" aria-hidden="true">
        <div><div class="lbl"><span>Hours per month by hand</span><span id="hb">-</span></div><div class="bar"><i id="bb" style="width:100%"></i></div></div>
        <div><div class="lbl"><span>Hours per month with AI</span><span id="ha">-</span></div><div class="bar"><i id="ba"></i></div></div>
      </div>
      <div class="stats">
        <div class="stat"><span class="muted small">Hours saved / month</span><b id="hs">-</b></div>
        <div class="stat"><span class="muted small">Value saved / month</span><b id="vs">-</b></div>
        <div class="stat"><span class="muted small">Net / month</span><b id="nm">-</b></div>
        <div class="stat"><span class="muted small">Payback</span><b id="pb">-</b></div>
      </div>
      <h3 style="margin-top:14px">Assumptions to show a hiring manager</h3>
      <p class="small muted" id="memo"></p>
    </div>
  </section>
</main>
<script>
(function () {
  function $(id) { return document.getElementById(id); }
  function num(id) { var v = parseFloat($(id).value); return isFinite(v) && v > 0 ? v : 0; }
  function money(v) { var s = Math.abs(Math.round(v)).toLocaleString("en-US"); return (v < 0 ? "-$" : "$") + s; }
  function calc() {
    var perMonth = num("n") * 52 / 12;
    var hoursBefore = perMonth * num("m") / 60;
    var share = num("a") / 100;
    var hoursSaved = hoursBefore * share;
    var hoursAfter = hoursBefore - hoursSaved;
    var rate = num("r");
    var valueSaved = hoursSaved * rate;
    var net = valueSaved - num("t");
    var setup = num("s") * rate;
    var annual = net * 12 - setup;
    var payback = net > 0 ? setup / net : null;
    $("av").textContent = Math.round(share * 100);
    $("hb").textContent = hoursBefore.toFixed(1) + " h";
    $("ha").textContent = hoursAfter.toFixed(1) + " h";
    $("ba").style.width = hoursBefore > 0 ? Math.round(hoursAfter / hoursBefore * 100) + "%" : "0%";
    $("hs").textContent = hoursSaved.toFixed(1) + " h";
    $("vs").textContent = money(valueSaved);
    $("nm").textContent = money(net);
    $("annual").textContent = money(annual);
    $("annual").style.color = annual < 0 ? "var(--danger)" : "var(--accent)";
    $("pb").textContent = payback === null ? (setup === 0 && net > 0 ? "Immediate" : "Not yet") : (payback < 1 ? "< 1 month" : payback.toFixed(1) + " months");
    $("memo").textContent = "Assumes " + num("n") + " runs a week at " + num("m") + " minutes each, " + Math.round(share * 100) +
      "% handled by the AI workflow, " + money(rate) + "/hour loaded cost, " + money(num("t")) + "/month in tools and " + num("s") + " setup hours. Change any number above to stress-test it.";
  }
  var inputs = document.querySelectorAll("input");
  for (var i = 0; i < inputs.length; i++) { inputs[i].addEventListener("input", calc); }
  var btns = document.querySelectorAll("[data-s]");
  for (var j = 0; j < btns.length; j++) {
    btns[j].addEventListener("click", function () {
      $("a").value = this.getAttribute("data-s");
      for (var k = 0; k < btns.length; k++) { btns[k].setAttribute("aria-pressed", btns[k] === this ? "true" : "false"); }
      calc();
    });
  }
  calc();
})();
</script>`;

const TRIAGE_HTML = String.raw`<style>
.tk{display:flex;gap:10px;align-items:flex-start;width:100%;text-align:left;background:var(--card);color:var(--fg);border:1px solid var(--line);border-radius:8px;padding:10px;margin-bottom:8px}
.tk[aria-pressed="true"]{border-color:var(--accent);background:var(--soft)}
.tk .t{flex:1;min-width:0}
.tk .t b{display:block;overflow-wrap:anywhere}
.tk.done{opacity:.55}
.detail h2{overflow-wrap:anywhere}
.steps{margin:8px 0 0;padding-left:18px}
.fm{display:grid;gap:8px;grid-template-columns:repeat(2,minmax(0,1fr))}
.fm .full{grid-column:1/-1}
@media (max-width:640px){.fm{grid-template-columns:minmax(0,1fr)}}
</style>
<main class="wrap">
  <p class="eyebrow">Live demo &middot; sample data</p>
  <h1>__TITLE__</h1>
  <p class="sub">__SUBTITLE__</p>
  <section class="stats" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));margin-top:14px" id="stats"></section>
  <div class="row" style="margin-top:14px" role="group" aria-label="Filters">
    <button class="ghost" type="button" data-f="all" aria-pressed="true">All open</button>
    <button class="ghost" type="button" data-f="P1" aria-pressed="false">P1 only</button>
    <button class="ghost" type="button" data-f="risk" aria-pressed="false">SLA at risk</button>
    <input id="q" type="search" placeholder="Search tickets" aria-label="Search tickets" style="flex:1 1 150px;width:auto">
  </div>
  <section class="grid">
    <div><div id="list"></div></div>
    <div>
      <div class="card detail" id="detail"></div>
      <form class="card" id="add" style="margin-top:12px" onsubmit="return false">
        <h3>Log a new ticket</h3>
        <div class="fm">
          <div class="full"><label for="nt">What happened?</label><input id="nt" placeholder="e.g. Conveyor 3 motor overheating" maxlength="90"></div>
          <div><label for="na">Area</label><select id="na"><option>Maintenance</option><option>Safety</option><option>Scheduling</option><option>Customer</option><option>Billing</option></select></div>
          <div><label for="np">Priority</label><select id="np"><option>P1</option><option>P2</option><option selected>P3</option></select></div>
        </div>
        <button type="button" id="go" style="margin-top:10px">Add and triage</button>
      </form>
    </div>
  </section>
</main>
<script>
(function () {
  var SLA = { P1: 4, P2: 24, P3: 72 };
  var PLAYBOOK = {
    Maintenance: ["Confirm the asset is safe to keep running", "Check the last 3 work orders on this asset", "Assign the on-shift technician and set a parts check"],
    Safety: ["Isolate the area and notify the shift supervisor", "Capture photos and the exact time", "Open a safety record and assign an owner today"],
    Scheduling: ["Find the open slot nearest the original time", "Message the affected people with two options", "Log the reason so the pattern is visible"],
    Customer: ["Acknowledge within the hour with a named owner", "Pull the account history before replying", "Offer one concrete next step with a date"],
    Billing: ["Pull the invoice and the original order", "Check for a duplicate or a rate mismatch", "Correct, then confirm in writing"]
  };
  var tickets = [
    { id: 101, title: "Cooling fan noise on compressor 2", area: "Maintenance", p: "P2", age: 20, done: false },
    { id: 102, title: "Forklift brake pedal soft", area: "Safety", p: "P1", age: 3, done: false },
    { id: 103, title: "Double-booked MRI slot Thursday 9am", area: "Scheduling", p: "P2", age: 30, done: false },
    { id: 104, title: "Customer charged twice for March plan", area: "Billing", p: "P2", age: 8, done: false },
    { id: 105, title: "Loading dock door sensor intermittent", area: "Maintenance", p: "P3", age: 80, done: false },
    { id: 106, title: "Wet floor near entrance B, no signage", area: "Safety", p: "P1", age: 6, done: false },
    { id: 107, title: "Refund request waiting on approval", area: "Customer", p: "P3", age: 40, done: false },
    { id: 108, title: "Label printer jams on night shift", area: "Maintenance", p: "P3", age: 12, done: false }
  ];
  var next = 109, filter = "all", query = "", sel = 102;
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function risk(t) { return !t.done && t.age >= SLA[t.p] * 0.75; }
  function breached(t) { return !t.done && t.age >= SLA[t.p]; }
  function visible() {
    return tickets.filter(function (t) {
      if (t.done) return false;
      if (filter === "P1" && t.p !== "P1") return false;
      if (filter === "risk" && !risk(t)) return false;
      if (query && (t.title + " " + t.area).toLowerCase().indexOf(query) < 0) return false;
      return true;
    }).sort(function (a, b) { return (b.age / SLA[b.p]) - (a.age / SLA[a.p]); });
  }
  function stat(label, value) { var d = el("div", "stat"); d.appendChild(el("span", "muted small", label)); d.appendChild(el("b", "", String(value))); return d; }
  function render() {
    var open = tickets.filter(function (t) { return !t.done; });
    var s = $("stats"); s.textContent = "";
    s.appendChild(stat("Open", open.length));
    s.appendChild(stat("P1 open", open.filter(function (t) { return t.p === "P1"; }).length));
    s.appendChild(stat("SLA breached", open.filter(breached).length));
    s.appendChild(stat("Resolved", tickets.length - open.length));
    var list = $("list"); list.textContent = "";
    var rows = visible();
    if (!rows.length) list.appendChild(el("p", "muted", "Nothing matches. Clear the filter or log a ticket."));
    rows.forEach(function (t) {
      var b = el("button", "tk"); b.type = "button"; b.setAttribute("aria-pressed", t.id === sel ? "true" : "false");
      var pill = el("span", "pill " + (t.p === "P1" ? "bad" : t.p === "P2" ? "warn" : ""), t.p);
      var box = el("span", "t"); box.appendChild(el("b", "", t.title));
      var left = SLA[t.p] - t.age;
      box.appendChild(el("span", "small " + (breached(t) ? "pill bad" : "muted"), t.area + " \u00b7 " + (left <= 0 ? "SLA breached by " + (-left) + "h" : left + "h left")));
      b.appendChild(pill); b.appendChild(box);
      b.addEventListener("click", function () { sel = t.id; render(); });
      list.appendChild(b);
    });
    var d = $("detail"); d.textContent = "";
    var t = tickets.filter(function (x) { return x.id === sel && !x.done; })[0];
    if (!t) { d.appendChild(el("p", "muted", "Select a ticket to see the suggested next steps.")); return; }
    d.appendChild(el("p", "eyebrow", "Ticket #" + t.id + " \u00b7 " + t.area));
    d.appendChild(el("h2", "", t.title));
    d.appendChild(el("p", "muted small", "Priority " + t.p + ", open for " + t.age + "h, target " + SLA[t.p] + "h."));
    d.appendChild(el("h3", "", "Suggested next steps"));
    var ol = el("ol", "steps"); PLAYBOOK[t.area].forEach(function (x) { ol.appendChild(el("li", "", x)); }); d.appendChild(ol);
    var done = el("button", "", "Mark resolved"); done.type = "button"; done.style.marginTop = "12px";
    done.addEventListener("click", function () { t.done = true; var r = visible()[0]; sel = r ? r.id : null; render(); });
    d.appendChild(done);
  }
  var fb = document.querySelectorAll("[data-f]");
  for (var i = 0; i < fb.length; i++) {
    fb[i].addEventListener("click", function () {
      filter = this.getAttribute("data-f");
      for (var k = 0; k < fb.length; k++) fb[k].setAttribute("aria-pressed", fb[k] === this ? "true" : "false");
      render();
    });
  }
  $("q").addEventListener("input", function () { query = this.value.toLowerCase().trim(); render(); });
  $("go").addEventListener("click", function () {
    var title = $("nt").value.trim(); if (!title) { $("nt").focus(); return; }
    var t = { id: next++, title: title, area: $("na").value, p: $("np").value, age: 0, done: false };
    tickets.push(t); sel = t.id; $("nt").value = ""; render();
  });
  render();
})();
</script>`;

const AUDIT_HTML = String.raw`<style>
.tabs{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0 12px}
.crit{border-top:1px solid var(--line);padding:12px 0}
.crit:first-of-type{border-top:0}
.opts{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}
.opts button{flex:1 1 70px;padding:6px 8px;min-height:36px}
.facts{display:grid;gap:8px;grid-template-columns:repeat(2,minmax(0,1fr))}
@media (max-width:640px){.facts{grid-template-columns:minmax(0,1fr)}}
.memo{white-space:pre-wrap;font-size:.9rem;overflow-wrap:anywhere}
</style>
<main class="wrap">
  <p class="eyebrow">Case review &middot; worked example</p>
  <h1>__TITLE__</h1>
  <p class="sub">__SUBTITLE__</p>
  <div class="tabs" role="tablist">
    <button class="ghost" type="button" role="tab" data-tab="case" aria-selected="true">1 &middot; The case</button>
    <button class="ghost" type="button" role="tab" data-tab="rubric" aria-selected="false">2 &middot; Review it</button>
    <button class="ghost" type="button" role="tab" data-tab="memo" aria-selected="false">3 &middot; Memo</button>
  </div>
  <section class="card" id="p-case">
    <h2>Case 2291: possible duplicate vendor payment</h2>
    <div class="facts">
      <div class="stat"><span class="muted small">Vendor</span><b>Northline Supply Co.</b></div>
      <div class="stat"><span class="muted small">Amount paid twice</span><b>$18,420</b></div>
      <div class="stat"><span class="muted small">Payment dates</span><b>Mar 4 and Mar 11</b></div>
      <div class="stat"><span class="muted small">Approver</span><b>Same person both times</b></div>
    </div>
    <p style="margin-top:12px">Two payments went out for invoice INV-5513. The second invoice number has one extra character (INV-5513A). The vendor has not claimed the second payment. Review the case against the rubric, then read the memo it produces.</p>
    <button type="button" data-go="rubric">Start the review</button>
  </section>
  <section class="card" id="p-rubric" hidden>
    <h2>Rubric</h2>
    <div id="crits"></div>
    <button type="button" data-go="memo" style="margin-top:8px">See the memo</button>
  </section>
  <section class="card" id="p-memo" hidden>
    <h2>Review memo</h2>
    <div class="row" style="margin-bottom:10px"><span class="pill" id="risk">Not scored</span><span class="muted small" id="score"></span></div>
    <div class="bar" style="margin-bottom:12px"><i id="meter"></i></div>
    <div class="memo" id="memo"></div>
    <button class="ghost" type="button" id="reset" style="margin-top:12px">Start over</button>
  </section>
</main>
<script>
(function () {
  var CRIT = [
    { k: "Match", q: "Is the second invoice a duplicate of the first?", w: 3, hint: "Same vendor, amount and PO, near-identical number." },
    { k: "Control", q: "Did the system duplicate check run?", w: 2, hint: "Check for an exception log on Mar 11." },
    { k: "Approval", q: "Was there a second reviewer on the second payment?", w: 3, hint: "Same approver both times is a segregation-of-duties gap." },
    { k: "Recovery", q: "Has the vendor been asked for a credit or refund?", w: 2, hint: "Look for an email or case note." },
    { k: "Pattern", q: "Are there other near-duplicate invoices from this vendor?", w: 1, hint: "Search the last 12 months." }
  ];
  var CHOICES = [["met", "Concern", 1], ["part", "Unclear", 0.5], ["none", "No issue", 0]];
  var state = {};
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function show(tab) {
    ["case", "rubric", "memo"].forEach(function (t) { $("p-" + t).hidden = t !== tab; });
    var tabs = document.querySelectorAll("[data-tab]");
    for (var i = 0; i < tabs.length; i++) tabs[i].setAttribute("aria-selected", tabs[i].getAttribute("data-tab") === tab ? "true" : "false");
    if (tab === "memo") memo();
  }
  function buildCrits() {
    var box = $("crits"); box.textContent = "";
    CRIT.forEach(function (c, idx) {
      var wrap = el("div", "crit");
      wrap.appendChild(el("h3", "", (idx + 1) + ". " + c.q));
      wrap.appendChild(el("p", "muted small", c.hint));
      var opts = el("div", "opts");
      CHOICES.forEach(function (ch) {
        var b = el("button", "ghost", ch[1]); b.type = "button";
        b.setAttribute("aria-pressed", state[c.k] && state[c.k].v === ch[0] ? "true" : "false");
        b.addEventListener("click", function () { state[c.k] = state[c.k] || {}; state[c.k].v = ch[0]; state[c.k].s = ch[2]; buildCrits(); });
        opts.appendChild(b);
      });
      wrap.appendChild(opts);
      var note = el("input"); note.placeholder = "Evidence or note (optional)"; note.maxLength = 120; note.setAttribute("aria-label", "Note for " + c.k);
      note.value = (state[c.k] && state[c.k].n) || "";
      note.addEventListener("input", function () { state[c.k] = state[c.k] || {}; state[c.k].n = note.value; });
      wrap.appendChild(note);
      box.appendChild(wrap);
    });
  }
  function memo() {
    var total = 0, got = 0, answered = 0, lines = [];
    CRIT.forEach(function (c) {
      total += c.w;
      var a = state[c.k];
      if (a && a.v) { answered++; got += c.w * a.s; lines.push("- " + c.k + ": " + (a.v === "met" ? "concern raised" : a.v === "part" ? "unclear, needs follow-up" : "no issue found") + (a.n ? " (" + a.n + ")" : "")); }
      else lines.push("- " + c.k + ": not reviewed");
    });
    var pct = Math.round(got / total * 100);
    var level = answered < CRIT.length ? "Incomplete" : pct >= 60 ? "High risk" : pct >= 30 ? "Medium risk" : "Low risk";
    $("risk").textContent = level;
    $("risk").className = "pill " + (level === "High risk" ? "bad" : level === "Medium risk" ? "warn" : level === "Low risk" ? "good" : "");
    $("score").textContent = answered + " of " + CRIT.length + " criteria reviewed \u00b7 weighted score " + pct + "/100";
    $("meter").style.width = pct + "%";
    var action = level === "High risk" ? "Recommend: hold further payments to this vendor, request a credit for the duplicate, and add a second approver rule above $10,000."
      : level === "Medium risk" ? "Recommend: confirm the duplicate with the vendor and document the control gap before closing."
      : level === "Low risk" ? "Recommend: close the case with a short note on why the second payment was valid."
      : "Finish the rubric to get a recommendation.";
    $("memo").textContent = "Case 2291 - Northline Supply Co. - $18,420\n\nFindings\n" + lines.join("\n") + "\n\n" + action;
  }
  var nav = document.querySelectorAll("[data-tab],[data-go]");
  for (var i = 0; i < nav.length; i++) nav[i].addEventListener("click", function () { show(this.getAttribute("data-tab") || this.getAttribute("data-go")); });
  $("reset").addEventListener("click", function () { state = {}; buildCrits(); show("case"); });
  buildCrits();
})();
</script>`;

export type SandboxTemplateMeta = {
  id: SandboxTemplateId;
  name: string;
  shortLabel: string;
  summary: string;
  targetRoles: string;
  defaultTitle: string;
  defaultSubtitle: string;
  defaultTheme: SandboxTheme;
  keywords: string[];
};

export const SANDBOX_TEMPLATES: Record<SandboxTemplateId, SandboxTemplateMeta> = {
  "roi-calculator": {
    id: "roi-calculator",
    name: "AI Workflow ROI Calculator",
    shortLabel: "ROI Calculator",
    summary: "Visitors change the volume, time and cost of a workflow and see hours and dollars saved, payback and the assumptions behind it.",
    targetRoles: "Operations, finance, program and revenue roles",
    defaultTitle: "AI Workflow ROI Calculator",
    defaultSubtitle: "Change the numbers to see what automating this workflow is worth, and how fast it pays back.",
    defaultTheme: "light",
    keywords: ["roi", "calculator", "savings", "cost", "value", "payback", "estimate", "business case", "budget", "finance", "financial", "revenue", "accounting", "sales", "marketing", "forecast", "time saved", "hours"],
  },
  "ops-triage-dashboard": {
    id: "ops-triage-dashboard",
    name: "Live Operations Triage Dashboard",
    shortLabel: "Triage Dashboard",
    summary: "A working queue of sample tickets with priority, SLA clock, filters, suggested next steps and a form to log new ones.",
    targetRoles: "Operations, maintenance, support, scheduling and dispatch roles",
    defaultTitle: "Operations Triage Dashboard",
    defaultSubtitle: "Sort, filter and work a live queue the way I would on a shift. Sample data only.",
    defaultTheme: "light",
    keywords: ["triage", "queue", "ticket", "dashboard", "support", "maintenance", "dispatch", "scheduling", "sla", "priority", "incident", "work order", "operations"],
  },
  "case-review-audit": {
    id: "case-review-audit",
    name: "Case-Review Audit Micro-Site",
    shortLabel: "Case Review",
    summary: "A worked case with a scored rubric. Visitors review it step by step and get a risk rating and a written memo.",
    targetRoles: "Risk, compliance, claims, investigations and quality roles",
    defaultTitle: "Case Review Walkthrough",
    defaultSubtitle: "Review a real-world style case against my rubric and see the memo it produces.",
    defaultTheme: "amber",
    keywords: ["audit", "review", "case", "compliance", "risk", "fraud", "investigation", "claims", "rubric", "checklist", "quality", "underwriting", "eligibility", "policy", "regulatory", "insurance", "memo"],
  },
};

export const SANDBOX_TEMPLATE_LIST: SandboxTemplateMeta[] = [
  SANDBOX_TEMPLATES["roi-calculator"],
  SANDBOX_TEMPLATES["ops-triage-dashboard"],
  SANDBOX_TEMPLATES["case-review-audit"],
];

const TEMPLATE_HTML: Record<SandboxTemplateId, string> = {
  "roi-calculator": ROI_HTML,
  "ops-triage-dashboard": TRIAGE_HTML,
  "case-review-audit": AUDIT_HTML,
};

export function isSandboxTemplateId(value: unknown): value is SandboxTemplateId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(SANDBOX_TEMPLATES, value);
}

function clip(value: string | undefined, max: number): string {
  return (value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

export function renderSandboxTemplate(
  id: SandboxTemplateId,
  options: { title?: string; subtitle?: string; theme?: SandboxTheme; role?: string; prompt?: string } = {},
): SandboxApp {
  const meta = SANDBOX_TEMPLATES[id];
  const title = clip(options.title, SANDBOX_TITLE_MAX) || meta.defaultTitle;
  const subtitle = clip(options.subtitle, 220) || meta.defaultSubtitle;
  const html = TEMPLATE_HTML[id].replace(/__TITLE__/g, () => escapeSandboxText(title)).replace(/__SUBTITLE__/g, () => escapeSandboxText(subtitle));
  const role = clip(options.role, 120);
  const prompt = clip(options.prompt, 800);
  return {
    templateId: id,
    title,
    theme: options.theme && isSandboxTheme(options.theme) ? options.theme : meta.defaultTheme,
    html,
    ...(prompt ? { prompt } : {}),
    ...(role ? { role } : {}),
  };
}

export function pickSandboxTemplateForPrompt(text: string): SandboxTemplateId {
  const haystack = text.toLowerCase();
  let best: SandboxTemplateId = "ops-triage-dashboard";
  let bestScore = 0;
  for (const meta of SANDBOX_TEMPLATE_LIST) {
    const score = meta.keywords.reduce((sum, keyword) => sum + (new RegExp(`\\b${keyword}(?:s|ing|er)?\\b`).test(haystack) ? 1 : 0), 0);
    if (score > bestScore) {
      best = meta.id;
      bestScore = score;
    }
  }
  return best;
}

/**
 * Deterministic "AI-free" remix: picks the closest starter for the prompt/role and re-titles it.
 * Used by the API route when there is no LLM key or the model output fails validation.
 */
export function remixSandboxFromPrompt(input: {
  prompt?: string;
  role?: string;
  templateId?: SandboxTemplateId;
  title?: string;
  theme?: SandboxTheme;
}): SandboxApp {
  const prompt = clip(input.prompt, 800);
  const role = clip(input.role, 120);
  const templateId = input.templateId && isSandboxTemplateId(input.templateId) ? input.templateId : pickSandboxTemplateForPrompt(`${prompt} ${role}`);
  const meta = SANDBOX_TEMPLATES[templateId];
  const firstSentence = prompt.split(/(?<=[.!?])\s/)[0] ?? "";
  const subtitle = firstSentence && firstSentence.length >= 20 ? firstSentence : role ? `${meta.defaultSubtitle} Built for ${role} work.` : meta.defaultSubtitle;
  const title = clip(input.title, SANDBOX_TITLE_MAX) || (role ? `${role}: ${meta.defaultTitle}`.slice(0, SANDBOX_TITLE_MAX) : meta.defaultTitle);
  return renderSandboxTemplate(templateId, { title, subtitle, theme: input.theme, role, prompt });
}

/** Instant, zero-latency app for /u/demo and the studio's first paint. */
export const DEMO_SANDBOX_APP: SandboxApp = renderSandboxTemplate("roi-calculator", {
  title: "Intake Automation ROI Calculator",
  subtitle: "A hiring-manager-friendly business case: change the volume, time and cost and watch the payback move.",
});

/** The authoring contract handed to the LLM (route) — kept next to the validator so they stay in sync. */
export const SANDBOX_AUTHORING_RULES = [
  "Return ONE self-contained HTML fragment: markup, a single <style> block and one inline <script>. No <html>, <head>, <body> or <title> tags.",
  "Everything runs offline in a locked iframe: no fetch/XMLHttpRequest/WebSocket, no external scripts, fonts, images, links or CDNs, no localStorage/cookies, no parent/top/location/window.open, no eval, no postMessage.",
  "Images only as data: URIs (prefer none; use CSS and inline <svg>). Links only as #anchors.",
  "Use ES5-style plain JavaScript and the DOM. Build content with textContent, never trust innerHTML for typed input.",
  "Theme with CSS variables already defined: --bg --card --fg --muted --line --accent --accent-fg --soft --danger --warn --ok. Helper classes available: wrap, card, grid, row, field, stat, stats, pill, bar, muted, small, eyebrow, ghost (button), scroll.",
  "Mobile first: it must work at 360px wide. Do not use min-height:100vh or 100vh heights.",
  "Include realistic SAMPLE data labeled as sample data, working inputs/controls, and a visible result that changes as the visitor interacts.",
  "Never include a personal name of the learner. Do not claim real employers, metrics or credentials.",
].join("\n- ");
