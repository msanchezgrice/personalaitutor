/**
 * Proof Sandbox — deterministic, offline refiner.
 *
 * `refineSandboxApp(app, instruction)` applies a learner's plain-English edit request ("Add CSV export",
 * "Switch to Healthcare Ops metrics", "Rename to Claims Desk") to their CURRENT app without an LLM.
 * It is used by the studio when offline, and by `POST /api/proof/sandbox-generate` (mode "refine") when no
 * OpenAI key is configured or the model output fails the safety checks.
 *
 * Every change is a keyword-detected *module*. A module is up to three blocks — `<style>`, `<section>`,
 * `<script>` — each tagged `data-mast-module="<id>"`, so re-applying a module replaces it in place instead of
 * duplicating it (the sanitizer strips HTML comments, so comments can't be used as markers).
 *
 * Security: the instruction text is NEVER injected into the HTML. The only learner-derived string that
 * reaches markup is a new title, and it always goes through `escapeSandboxText`. Every injected script is
 * written to pass `validateSandboxHtml` (no clipboard, storage, network, postMessage, navigation ...), and
 * the final app is re-sanitized and re-validated; if it fails or grows past the size cap, the original app
 * is returned unchanged.
 *
 * Pure: no server-only, no React. Safe to import from the studio, the API route and tests.
 */

import {
  SANDBOX_MAX_BYTES,
  SANDBOX_TITLE_MAX,
  escapeSandboxText,
  isSandboxTheme,
  normalizeSandboxApp,
  sanitizeSandboxHtml,
  validateSandboxHtml,
  type SandboxApp,
  type SandboxTheme,
} from "@/lib/proof/sandbox-templates";

export type SandboxRefineModuleId =
  | "csv-export"
  | "domain-lens"
  | "assumptions"
  | "exec-summary"
  | "a11y-text"
  | "theme"
  | "retitle";

export type SandboxRefineResult = {
  app: SandboxApp;
  /** Human-readable list of what changed, in the order applied. Empty when nothing matched. */
  applied: string[];
  /** True when no module matched the instruction (the app is returned unchanged). */
  unmatched: boolean;
  /** Modules that matched but could not be applied safely (size cap / validation). */
  skipped?: string[];
};

export const SANDBOX_REFINE_INSTRUCTION_MAX = 600;

/** Quick chips shown in the studio's Refine composer. Each one maps to a deterministic module. */
export const SANDBOX_REFINE_SUGGESTIONS: ReadonlyArray<string> = [
  "Add CSV export",
  "Switch to Healthcare Ops metrics",
  "Add assumptions panel",
  "Add executive summary",
  "Larger text",
  "Dark theme",
];

/** Plain-language list of what the offline refiner understands (shown when nothing matched). */
export const SANDBOX_REFINE_CAPABILITIES =
  "CSV export, industry metrics (healthcare, insurance, retail, public sector, finance, manufacturing), an assumptions + human-review panel, an executive summary, larger text, a theme (dark, light, forest, amber) or a new title (\"Rename to ...\")";

/* ------------------------------------------------------------------ */
/* Domain lenses                                                       */
/* ------------------------------------------------------------------ */

export type SandboxDomainLens = {
  id: string;
  label: string;
  keywords: string[];
  kpis: Array<[label: string, value: string]>;
  /** [source term, replacement]. Lower-case, whole-word, case-preserving at runtime. */
  terms: Array<[from: string, to: string]>;
};

export const SANDBOX_DOMAIN_LENSES: ReadonlyArray<SandboxDomainLens> = [
  {
    id: "healthcare",
    label: "Healthcare Ops",
    keywords: ["healthcare", "health care", "hospital", "clinic", "clinical", "patient", "medical", "nursing", "care team"],
    kpis: [
      ["Patients seen / day", "184"],
      ["Avg wait to triage", "22 min"],
      ["Bed occupancy", "87%"],
      ["Prior-auth backlog", "41"],
    ],
    terms: [
      ["tickets", "patient cases"],
      ["ticket", "patient case"],
      ["customers", "patients"],
      ["customer", "patient"],
      ["workflows", "care pathways"],
      ["workflow", "care pathway"],
      ["vendors", "suppliers"],
      ["vendor", "supplier"],
      ["invoices", "claims"],
      ["invoice", "claim"],
      ["maintenance", "facilities"],
      ["billing", "revenue cycle"],
    ],
  },
  {
    id: "insurance",
    label: "Insurance Claims",
    keywords: ["insurance", "insurer", "claims", "claim", "underwriting", "policyholder", "adjuster", "carrier"],
    kpis: [
      ["Open claims", "312"],
      ["Avg cycle time", "9.4 days"],
      ["Straight-through rate", "38%"],
      ["Reopen rate", "4.1%"],
    ],
    terms: [
      ["tickets", "claims"],
      ["ticket", "claim"],
      ["customers", "policyholders"],
      ["customer", "policyholder"],
      ["workflows", "claims processes"],
      ["workflow", "claims process"],
      ["vendors", "providers"],
      ["vendor", "provider"],
      ["invoices", "claim payments"],
      ["invoice", "claim payment"],
      ["billing", "premium accounting"],
    ],
  },
  {
    id: "retail",
    label: "Retail Ops",
    keywords: ["retail", "store", "stores", "ecommerce", "e-commerce", "merchandising", "inventory", "shop", "grocery"],
    kpis: [
      ["Sell-through", "64%"],
      ["Out-of-stock SKUs", "23"],
      ["Avg basket", "$41.80"],
      ["Returns rate", "7.2%"],
    ],
    terms: [
      ["tickets", "store issues"],
      ["ticket", "store issue"],
      ["customers", "shoppers"],
      ["customer", "shopper"],
      ["workflows", "store routines"],
      ["workflow", "store routine"],
      ["vendors", "suppliers"],
      ["vendor", "supplier"],
      ["scheduling", "staff rostering"],
      ["maintenance", "store upkeep"],
    ],
  },
  {
    id: "public-sector",
    label: "Public Sector",
    keywords: ["public sector", "government", "gov", "agency", "municipal", "city", "county", "citizen", "resident", "permit", "civic"],
    kpis: [
      ["Permit applications", "1,240"],
      ["Median days to decision", "18"],
      ["Backlog over 30 days", "96"],
      ["Resident satisfaction", "81%"],
    ],
    terms: [
      ["tickets", "service requests"],
      ["ticket", "service request"],
      ["customers", "residents"],
      ["customer", "resident"],
      ["workflows", "service processes"],
      ["workflow", "service process"],
      ["vendors", "contractors"],
      ["vendor", "contractor"],
      ["invoices", "payment requests"],
      ["invoice", "payment request"],
      ["billing", "fees and payments"],
    ],
  },
  {
    id: "finance",
    label: "Finance & Risk",
    keywords: ["finance", "financial", "banking", "bank", "risk", "fintech", "lending", "credit", "accounting", "fp&a", "treasury", "aml", "kyc"],
    kpis: [
      ["Exceptions flagged", "57"],
      ["Avg review time", "14 min"],
      ["Loss avoided", "$212K"],
      ["False-positive rate", "12%"],
    ],
    terms: [
      ["tickets", "exceptions"],
      ["ticket", "exception"],
      ["customers", "clients"],
      ["customer", "client"],
      ["workflows", "control processes"],
      ["workflow", "control process"],
      ["vendors", "counterparties"],
      ["vendor", "counterparty"],
      ["maintenance", "operations"],
    ],
  },
  {
    id: "manufacturing",
    label: "Manufacturing & Logistics",
    keywords: ["manufacturing", "manufacturer", "factory", "plant", "logistics", "warehouse", "supply chain", "shipping", "fleet", "distribution", "freight"],
    kpis: [
      ["OEE", "71%"],
      ["On-time shipments", "93%"],
      ["Unplanned downtime", "6.5 h / wk"],
      ["Scrap rate", "2.3%"],
    ],
    terms: [
      ["tickets", "work orders"],
      ["ticket", "work order"],
      ["customers", "buyers"],
      ["customer", "buyer"],
      ["workflows", "production flows"],
      ["workflow", "production flow"],
      ["vendors", "suppliers"],
      ["vendor", "supplier"],
      ["billing", "freight accounts"],
    ],
  },
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function wordRe(term: string, flags = "i"): RegExp {
  return new RegExp(`(^|[^a-z0-9])${escapeRegex(term)}(?![a-z0-9])`, flags);
}

/**
 * Loop guard: a relabel pair is only kept when its replacement contains NONE of the lens's source terms
 * (whole-word). That makes the runtime relabel idempotent, so the MutationObserver can never ping-pong.
 */
export function safeDomainTerms(lens: SandboxDomainLens): Array<[string, string]> {
  const sources = lens.terms.map(([from]) => from.toLowerCase());
  return lens.terms
    .filter(([, to]) => !sources.some((from) => wordRe(from).test(to)))
    .map(([from, to]) => [from.toLowerCase(), to] as [string, string])
    .sort((a, b) => b[0].length - a[0].length);
}

/* ------------------------------------------------------------------ */
/* Markup helpers (code-aware)                                         */
/* ------------------------------------------------------------------ */

type Segment = { code: boolean; start: number; end: number; text: string };

const CODE_BLOCK_RE = /<(script|style)\b[^>]*>[\s\S]*?<\/\1\b[^>]*>/gi;

function segmentsOf(html: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of html.matchAll(CODE_BLOCK_RE)) {
    const start = m.index ?? 0;
    if (start > last) out.push({ code: false, start: last, end: start, text: html.slice(last, start) });
    out.push({ code: true, start, end: start + m[0].length, text: m[0] });
    last = start + m[0].length;
  }
  if (last < html.length) out.push({ code: false, start: last, end: html.length, text: html.slice(last) });
  return out;
}

function moduleAttr(id: string): RegExp {
  return new RegExp(`\\bdata-mast-module\\s*=\\s*(["'])${escapeRegex(id)}\\1`, "i");
}

/** Finds a `<style>` / `<script>` block tagged with the module id. */
function findCodeBlock(html: string, tag: "style" | "script", id: string): { start: number; end: number } | null {
  const attr = moduleAttr(id);
  for (const seg of segmentsOf(html)) {
    if (!seg.code) continue;
    const open = /^<(script|style)\b[^>]*>/i.exec(seg.text);
    if (open && open[1]?.toLowerCase() === tag && attr.test(open[0])) return { start: seg.start, end: seg.end };
  }
  return null;
}

/** Finds a module `<section>` in markup (never inside script/style). Module sections never nest sections. */
function findSection(html: string, id: string): { start: number; end: number } | null {
  const attr = moduleAttr(id);
  for (const seg of segmentsOf(html)) {
    if (seg.code) continue;
    for (const m of seg.text.matchAll(/<section\b[^>]*>/gi)) {
      if (!attr.test(m[0])) continue;
      const openAt = m.index ?? 0;
      const close = /<\/section\s*>/i.exec(seg.text.slice(openAt + m[0].length));
      const end = close ? openAt + m[0].length + close.index + close[0].length : seg.text.length;
      return { start: seg.start + openAt, end: seg.start + end };
    }
  }
  return null;
}

function splice(html: string, start: number, end: number, insert: string): string {
  return html.slice(0, start) + insert + html.slice(end);
}

/** Where a new bottom section goes: before the last `</main>` in markup, else at the end of the markup. */
function bottomInsertAt(html: string): number {
  let at = -1;
  for (const seg of segmentsOf(html)) {
    if (seg.code) continue;
    const re = /<\/main\s*>/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(seg.text))) at = seg.start + m.index;
  }
  if (at >= 0) return at;
  // No <main>: put it after the last markup that is followed only by scripts/styles.
  const segs = segmentsOf(html);
  for (let i = segs.length - 1; i >= 0; i -= 1) {
    const seg = segs[i]!;
    if (!seg.code && seg.text.trim()) return seg.end;
  }
  return html.length;
}

/** Where a top section goes: right after the first `<h1>` (and a directly following `<p>` subtitle). */
function topInsertAt(html: string): number {
  for (const seg of segmentsOf(html)) {
    if (seg.code) continue;
    const h1 = /<h1\b[^>]*>[\s\S]*?<\/h1\s*>/i.exec(seg.text);
    if (!h1) continue;
    let at = h1.index + h1[0].length;
    const sub = /^\s*<p\b[^>]*>[\s\S]*?<\/p\s*>/i.exec(seg.text.slice(at));
    if (sub) at += sub[0].length;
    return seg.start + at;
  }
  return bottomInsertAt(html);
}

type ModuleParts = {
  style?: string;
  section?: string;
  placement?: "top" | "bottom";
  script?: string;
};

function upsertModule(html: string, id: string, parts: ModuleParts): string {
  let out = html;
  if (parts.style !== undefined) {
    const block = `<style data-mast-module="${id}">${parts.style}</style>`;
    const found = findCodeBlock(out, "style", id);
    out = found ? splice(out, found.start, found.end, block) : `${block}\n${out}`;
  }
  if (parts.section !== undefined) {
    const found = findSection(out, id);
    if (found) out = splice(out, found.start, found.end, parts.section);
    else {
      const at = parts.placement === "top" ? topInsertAt(out) : bottomInsertAt(out);
      out = splice(out, at, at, `\n${parts.section}\n`);
    }
  }
  if (parts.script !== undefined) {
    const block = `<script data-mast-module="${id}">${parts.script}</script>`;
    const found = findCodeBlock(out, "script", id);
    out = found ? splice(out, found.start, found.end, block) : `${out}\n${block}`;
  }
  return out;
}

function removeModule(html: string, id: string): string {
  let out = html;
  for (let guard = 0; guard < 6; guard += 1) {
    const found = findCodeBlock(out, "style", id) ?? findCodeBlock(out, "script", id) ?? findSection(out, id);
    if (!found) break;
    out = splice(out, found.start, found.end, "");
  }
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

export function hasSandboxModule(html: string, id: string): boolean {
  return Boolean(findCodeBlock(html, "style", id) ?? findCodeBlock(html, "script", id) ?? findSection(html, id));
}

/* ------------------------------------------------------------------ */
/* Module builders                                                     */
/* ------------------------------------------------------------------ */

const BASE_STYLE = `.mast-mod{margin-top:16px}.mast-mod h2{margin-bottom:6px}.mast-mod textarea{min-height:120px;font:12px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace;white-space:pre;overflow:auto;resize:vertical;margin-top:10px}.mast-mod .row{margin-top:8px}`;

function ensureBase(html: string): string {
  return upsertModule(html, "mast-base", { style: BASE_STYLE });
}

/** Shared helper used by the CSV and summary scripts: is this element inside an add-on module (not the lens)? */
const IN_MODULE_FN = `function inMod(el){for(var p=el;p;p=p.parentNode){if(p.nodeType===1&&p.getAttribute("data-mast-module")&&p.getAttribute("data-mast-module")!=="domain-lens")return true}return false}`;

const CSV_SECTION = `<section data-mast-module="csv-export" class="card mast-mod" aria-labelledby="mast-csv-h">
<h2 id="mast-csv-h">Export as CSV</h2>
<p class="small muted">Builds a CSV from the tables on this page, or from the inputs and results when there are no tables. Downloads are disabled in this locked sandbox, so select the text and copy it into a spreadsheet.</p>
<div class="row"><button type="button" id="mast-csv-go">Build CSV</button><button type="button" class="ghost" id="mast-csv-sel">Select all</button><span class="small muted" id="mast-csv-st" role="status"></span></div>
<textarea id="mast-csv-out" readonly aria-label="CSV output" rows="6"></textarea>
</section>`;

const CSV_SCRIPT = String.raw`(function () {
  function $(id) { return document.getElementById(id); }
  __IN_MOD__
  function q(v) { v = String(v == null ? "" : v).replace(/\s+/g, " ").trim(); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function txt(el) { return el ? el.textContent : ""; }
  function build() {
    var rows = [], tables = document.querySelectorAll("table"), i, j, k;
    for (i = 0; i < tables.length; i++) {
      if (inMod(tables[i])) continue;
      if (rows.length) rows.push("");
      var trs = tables[i].querySelectorAll("tr");
      for (j = 0; j < trs.length; j++) {
        var cells = trs[j].querySelectorAll("th,td"), line = [];
        for (k = 0; k < cells.length; k++) line.push(q(txt(cells[k])));
        if (line.length) rows.push(line.join(","));
      }
    }
    if (rows.length) return { csv: rows.join("\n"), n: rows.length };
    rows.push("Field,Value");
    var labels = document.querySelectorAll("label[for]");
    for (i = 0; i < labels.length; i++) {
      var input = $(labels[i].getAttribute("for"));
      if (!input || inMod(input) || input.type === "checkbox" || input.type === "radio") continue;
      var val = input.tagName === "SELECT" && input.selectedIndex >= 0 ? input.options[input.selectedIndex].text : input.value;
      rows.push(q(txt(labels[i])) + "," + q(val));
    }
    var stats = document.querySelectorAll(".stat");
    for (i = 0; i < stats.length; i++) {
      if (inMod(stats[i])) continue;
      var lab = stats[i].querySelector("span"), b = stats[i].querySelector("b");
      if (b) rows.push(q(lab ? txt(lab) : "Result") + "," + q(txt(b)));
    }
    return { csv: rows.join("\n"), n: rows.length - 1 };
  }
  $("mast-csv-go").addEventListener("click", function () {
    var r = build();
    $("mast-csv-out").value = r.csv;
    $("mast-csv-st").textContent = r.n ? r.n + " rows ready. Select all, then copy." : "Nothing to export yet.";
  });
  $("mast-csv-sel").addEventListener("click", function () {
    var ta = $("mast-csv-out");
    if (!ta.value) ta.value = build().csv;
    ta.focus(); ta.select();
    $("mast-csv-st").textContent = "Selected. Press Ctrl+C (or Cmd+C) to copy.";
  });
})();`.replace("__IN_MOD__", IN_MODULE_FN);

function domainLensSection(lens: SandboxDomainLens): string {
  const tiles = lens.kpis
    .map(([label, value]) => `<div class="stat"><span class="muted small">${escapeSandboxText(label)}</span><b>${escapeSandboxText(value)}</b></div>`)
    .join("");
  return `<section data-mast-module="domain-lens" class="card mast-mod mast-lens" aria-label="${escapeSandboxText(lens.label)} metrics" data-lens="${escapeSandboxText(lens.id)}">
<p class="eyebrow">${escapeSandboxText(lens.label)} lens &middot; sample data</p>
<div class="stats mast-kpis">${tiles}</div>
<p class="small muted" style="margin:8px 0 0">Illustrative sample figures for a ${escapeSandboxText(lens.label.toLowerCase())} team, not real results. Labels on this page use ${escapeSandboxText(lens.label.toLowerCase())} terms.</p>
</section>`;
}

const LENS_STYLE = `.mast-kpis{grid-template-columns:repeat(auto-fit,minmax(140px,1fr))}`;

function domainLensScript(lens: SandboxDomainLens): string {
  const terms = JSON.stringify(safeDomainTerms(lens)).replace(/</g, "\\u003c");
  return String.raw`(function () {
  var T = __TERMS__;
  if (!T.length || !document.body || !document.createTreeWalker) return;
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, OPTION: 1, SELECT: 1, CODE: 1, PRE: 1 };
  var map = {}, src = [], i;
  for (i = 0; i < T.length; i++) { map[T[i][0]] = T[i][1]; src.push(T[i][0]); }
  var pat = "(^|[^A-Za-z0-9])(" + src.join("|") + ")(?![A-Za-z0-9])";
  var probe = new RegExp(pat, "i");
  function cased(w, r) {
    if (w.length > 1 && w === w.toUpperCase()) return r.toUpperCase();
    if (w.charAt(0) !== w.charAt(0).toLowerCase()) return r.charAt(0).toUpperCase() + r.slice(1);
    return r;
  }
  function fix(s) { return s.replace(new RegExp(pat, "gi"), function (m, pre, w) { var r = map[w.toLowerCase()]; return r ? pre + cased(w, r) : m; }); }
  function skip(n) { for (var p = n.parentNode; p && p.nodeType === 1; p = p.parentNode) { if (SKIP[p.nodeName]) return true; } return false; }
  var busy = false;
  function run() {
    if (busy) return 0;
    busy = true;
    var changed = 0;
    try {
      var w = document.createTreeWalker(document.body, 4, null), n, list = [];
      while ((n = w.nextNode())) list.push(n);
      for (var k = 0; k < list.length; k++) {
        var v = list[k].nodeValue;
        if (!v || !probe.test(v) || skip(list[k])) continue;
        var nv = fix(v);
        if (nv !== v) { list[k].nodeValue = nv; changed++; }
      }
    } catch (e) {}
    busy = false;
    return changed;
  }
  run();
  if (!window.MutationObserver) return;
  var opts = { childList: true, subtree: true, characterData: true };
  var windowStart = Date.now(), passes = 0;
  var mo = new MutationObserver(function () {
    if (busy) return;
    var now = Date.now();
    if (now - windowStart > 1000) { windowStart = now; passes = 0; }
    if (++passes > 40) return;
    mo.disconnect();
    run();
    mo.observe(document.body, opts);
  });
  mo.observe(document.body, opts);
})();`.replace("__TERMS__", () => terms);
}

const ASSUMPTIONS_SECTION = `<section data-mast-module="assumptions" class="card mast-mod" aria-labelledby="mast-asm-h">
<h2 id="mast-asm-h">Assumptions &amp; methodology</h2>
<ul class="small mast-asm">
<li>All figures and records here are sample data, labeled as such, for illustration only.</li>
<li>Results are calculated live in the browser from the inputs on this page; change any input to stress-test them.</li>
<li>Nothing leaves this page: it runs offline in a locked sandbox with no network or storage access.</li>
<li>Estimates leave out change management, training time and integration work unless they are entered above.</li>
<li>Before a real rollout, baseline numbers should be measured for two to four weeks, not estimated.</li>
</ul>
<h3 style="margin-top:12px">Human-in-the-loop checklist</h3>
<p class="small muted">Tick the controls a real deployment would have in place.</p>
<ul class="clean mast-hitl" id="mast-hitl">
<li><label><input type="checkbox"> A person reviews AI suggestions before they reach a customer or a record.</label></li>
<li><label><input type="checkbox"> Low-confidence and edge cases route to a named owner.</label></li>
<li><label><input type="checkbox"> Every decision is logged with who approved it and when.</label></li>
<li><label><input type="checkbox"> Outputs are spot-checked weekly against a manual sample.</label></li>
<li><label><input type="checkbox"> There is a clear, tested way to switch the automation off.</label></li>
</ul>
<p class="small" style="margin-top:8px"><span class="pill" id="mast-hitl-st">0 of 5 controls in place</span></p>
</section>`;

const ASSUMPTIONS_STYLE = `.mast-asm{margin:0 0 4px;padding-left:18px}.mast-asm li{margin-bottom:4px}.mast-hitl li{margin-bottom:6px}.mast-hitl label{display:flex;gap:8px;align-items:flex-start;font-weight:500;margin:0}.mast-hitl input[type=checkbox]{width:18px;height:18px;min-height:0;padding:0;margin:2px 0 0;flex:0 0 auto;accent-color:var(--accent)}`;

const ASSUMPTIONS_SCRIPT = String.raw`(function () {
  var box = document.getElementById("mast-hitl"), st = document.getElementById("mast-hitl-st");
  if (!box || !st) return;
  function count() {
    var all = box.querySelectorAll("input[type=checkbox]"), n = 0;
    for (var i = 0; i < all.length; i++) if (all[i].checked) n++;
    st.textContent = n + " of " + all.length + " controls in place";
    st.className = "pill " + (n === all.length ? "good" : n >= 3 ? "warn" : "bad");
  }
  box.addEventListener("change", count);
  count();
})();`;

const SUMMARY_SECTION = `<section data-mast-module="exec-summary" class="card mast-mod" aria-labelledby="mast-sum-h">
<h2 id="mast-sum-h">Executive summary</h2>
<p class="small muted">A short, copy-ready summary of this page and its current numbers. Refresh it after you change any input.</p>
<div class="row"><button type="button" id="mast-sum-go">Refresh summary</button><button type="button" class="ghost" id="mast-sum-sel">Select all</button><span class="small muted" id="mast-sum-st" role="status"></span></div>
<textarea id="mast-sum-out" readonly aria-label="Executive summary" rows="7"></textarea>
</section>`;

const SUMMARY_SCRIPT = String.raw`(function () {
  function $(id) { return document.getElementById(id); }
  __IN_MOD__
  function clean(s) { return String(s || "").replace(/\s+/g, " ").trim(); }
  function build() {
    var h1 = document.querySelector("h1"), sub = document.querySelector(".sub");
    var lines = ["Executive summary: " + (h1 ? clean(h1.textContent) : "Interactive proof")];
    if (sub && !inMod(sub)) lines.push(clean(sub.textContent));
    var stats = document.querySelectorAll(".stat"), facts = [];
    for (var i = 0; i < stats.length && facts.length < 12; i++) {
      if (inMod(stats[i])) continue;
      var lab = stats[i].querySelector("span"), b = stats[i].querySelector("b");
      if (b && clean(b.textContent)) facts.push("- " + (lab ? clean(lab.textContent) : "Result") + ": " + clean(b.textContent));
    }
    if (facts.length) { lines.push(""); lines.push("Key figures right now:"); lines = lines.concat(facts); }
    lines.push("");
    lines.push("Figures are sample data calculated live on this page. Change the inputs to test the assumptions.");
    return lines.join("\n");
  }
  function refresh() { $("mast-sum-out").value = build(); $("mast-sum-st").textContent = "Updated."; }
  $("mast-sum-go").addEventListener("click", refresh);
  $("mast-sum-sel").addEventListener("click", function () { var ta = $("mast-sum-out"); if (!ta.value) ta.value = build(); ta.focus(); ta.select(); $("mast-sum-st").textContent = "Selected. Press Ctrl+C (or Cmd+C) to copy."; });
  setTimeout(refresh, 60);
})();`.replace("__IN_MOD__", IN_MODULE_FN);

const A11Y_STYLE = `body{font-size:17.5px;line-height:1.6}h1{font-size:clamp(1.6rem,5.2vw,2.2rem)}h2{font-size:1.2rem}h3{font-size:1.06rem}.small{font-size:.94rem}.eyebrow{font-size:.84rem}label{font-size:.98rem}.pill{font-size:.86rem}.stat b{font-size:1.55rem}table{font-size:1rem}button,input,select,textarea{min-height:46px}.muted,.sub{color:var(--fg);opacity:.86}a,button{text-underline-offset:3px}:focus-visible{outline:3px solid var(--accent);outline-offset:2px}@media (prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important;animation:none!important}}`;

/* ------------------------------------------------------------------ */
/* Instruction parsing                                                 */
/* ------------------------------------------------------------------ */

function normalizeInstruction(instruction: string): string {
  return String(instruction ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .slice(0, SANDBOX_REFINE_INSTRUCTION_MAX)
    .trim();
}

const REMOVE_RE = /^\s*(?:please\s+)?(?:remove|drop|delete|hide|take out|get rid of|undo)\b/i;

const DETECT: Record<Exclude<SandboxRefineModuleId, "theme" | "retitle" | "domain-lens">, RegExp> = {
  "csv-export": /\b(?:csv|export|download|spreadsheet|excel)\b/i,
  assumptions: /\b(?:assumptions?|methodology|methods?\s+panel|human[- ]in[- ]the[- ]loop|hitl|human review|review checklist|guardrails?)\b/i,
  "exec-summary": /\b(?:exec(?:utive)?\s+summary|summary|summari[sz]e|tl;?dr|one[- ]pager)\b/i,
  "a11y-text": /\b(?:(?:larger|bigger|large|big)\s+(?:text|font|type)|accessib\w*|a11y|readab\w*|font\s+size|increase\s+(?:the\s+)?(?:text|font)|easier\s+to\s+read)\b/i,
};

const THEME_RES: RegExp[] = [
  /\b(dark|light|forest|amber)\s+(?:theme|mode|colou?rs?|palette|look|skin)\b/i,
  /\b(?:theme|mode|palette|colou?rs?)\s*(?:to|=|:|as)?\s*(dark|light|forest|amber)\b/i,
  /\b(?:make\s+it|go|switch\s+to|use)\s+(dark|light|forest|amber)\b/i,
  /^\s*(dark|light|forest|amber)\s*$/i,
];

function detectTheme(text: string): SandboxTheme | null {
  for (const re of THEME_RES) {
    const m = re.exec(text);
    const value = m?.[1]?.toLowerCase();
    if (value && isSandboxTheme(value)) return value;
  }
  return null;
}

const RETITLE_RE =
  /\b(?:rename(?:\s+(?:it|this|the\s+app|the\s+tool|the\s+page))?(?:\s+(?:to|as))?|call\s+(?:it|this)|retitle(?:\s+(?:it|this))?(?:\s+(?:to|as))?|title\s+(?:it|this)|change\s+the\s+(?:title|name)\s+to|set\s+the\s+title\s+to|new\s+title\s*:?)\s+(.+)$/i;

/** Splits "rename to X and add CSV export" so the other request doesn't end up in the title. */
const RETITLE_STOP_RE =
  /\s*(?:[;.!]\s|\s(?:and|then|plus|also|,)\s+(?=(?:add|switch|make|use|include|show|give|larger|bigger|dark|light|forest|amber|remove|drop|turn|tailor|adapt|put)\b))/i;

/**
 * Detects "rename to X" / "call it X". Returns the new title (plain text, NOT escaped — callers must escape
 * before it touches HTML) and the rest of the instruction with the title removed, so words inside a title
 * ("Rename to Healthcare Desk") are not read as module keywords.
 */
export function detectSandboxRetitle(text: string): { title: string; remainder: string } | null {
  const m = RETITLE_RE.exec(text);
  if (!m?.[1]) return null;
  const rest = m[1];
  const stop = RETITLE_STOP_RE.exec(rest);
  const rawTitle = stop ? rest.slice(0, stop.index) : rest;
  const title = rawTitle
    .trim()
    .replace(/^["'\u201c\u2018]+|["'\u201d\u2019.]+$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, SANDBOX_TITLE_MAX);
  if (title.length < 2) return null;
  const remainder = `${text.slice(0, m.index)} ${stop ? rest.slice(stop.index) : ""}`.trim();
  return { title, remainder };
}

const LENS_TRIGGER_RE =
  /\b(?:metrics?|kpis?|terminology|terms|lens|domain|industry|sector|vertical|switch|tailor|adapt|reframe|convert|turn|make\s+it|version|language|labels?|for)\b/i;

export function detectSandboxDomainLens(text: string): SandboxDomainLens | null {
  const haystack = ` ${text.toLowerCase()} `;
  let best: SandboxDomainLens | null = null;
  let bestScore = 0;
  for (const lens of SANDBOX_DOMAIN_LENSES) {
    const score = lens.keywords.reduce((sum, keyword) => sum + (wordRe(keyword).test(haystack) ? keyword.length : 0), 0);
    if (score > bestScore) {
      best = lens;
      bestScore = score;
    }
  }
  if (!best) return null;
  return LENS_TRIGGER_RE.test(text) || /^\s*\S+(?:\s+\S+)?\s*$/.test(text) ? best : null;
}

function retitleHtml(html: string, title: string): string {
  for (const seg of segmentsOf(html)) {
    if (seg.code) continue;
    const m = /(<h1\b[^>]*>)([\s\S]*?)(<\/h1\s*>)/i.exec(seg.text);
    if (!m) continue;
    const start = seg.start + m.index + (m[1]?.length ?? 0);
    const end = start + (m[2]?.length ?? 0);
    return splice(html, start, end, escapeSandboxText(title));
  }
  return html;
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

const MODULE_LABEL: Record<string, string> = {
  "csv-export": "CSV export",
  "domain-lens": "industry metrics lens",
  assumptions: "assumptions + human-review panel",
  "exec-summary": "executive summary",
  "a11y-text": "larger, more readable text",
};

/**
 * Applies the learner's instruction to their current app. Never throws, never returns an app that fails
 * `validateSandboxHtml`, and never injects the instruction text raw into the HTML.
 */
export function refineSandboxApp(app: SandboxApp, instruction: string): SandboxRefineResult {
  const original: SandboxApp = { ...app };
  const text = normalizeInstruction(instruction);
  if (!text || typeof app?.html !== "string") return { app: original, applied: [], unmatched: true };

  const removing = REMOVE_RE.test(text);
  let html = app.html;
  let title = app.title;
  let theme: SandboxTheme = isSandboxTheme(app.theme) ? app.theme : "light";
  const applied: string[] = [];
  const skipped: string[] = [];

  // Retitle first: the rest of the instruction must not be read as part of other modules' keywords.
  const retitle = removing ? null : detectSandboxRetitle(text);
  const newTitle = retitle?.title ?? null;
  const moduleText = retitle ? retitle.remainder : text;

  if (newTitle) {
    html = retitleHtml(html, newTitle);
    title = newTitle;
    applied.push(`Renamed the app to \u201c${newTitle}\u201d`);
  }

  const lens = detectSandboxDomainLens(moduleText);
  const wants = {
    "csv-export": DETECT["csv-export"].test(moduleText),
    "domain-lens": Boolean(lens) || (removing && /\b(?:lens|metrics|kpis?|industry|domain)\b/i.test(moduleText)),
    assumptions: DETECT.assumptions.test(moduleText),
    "exec-summary": DETECT["exec-summary"].test(moduleText),
    "a11y-text": DETECT["a11y-text"].test(moduleText),
  };

  if (removing) {
    for (const id of Object.keys(wants) as Array<keyof typeof wants>) {
      if (!wants[id] || !hasSandboxModule(html, id)) continue;
      html = removeModule(html, id);
      applied.push(`Removed the ${MODULE_LABEL[id]}`);
    }
  } else {
    if (wants["domain-lens"] && lens) {
      html = upsertModule(ensureBase(html), "domain-lens", {
        style: LENS_STYLE,
        section: domainLensSection(lens),
        placement: "top",
        script: domainLensScript(lens),
      });
      applied.push(`Switched to ${lens.label} metrics and terminology (sample KPIs)`);
    }
    if (wants["csv-export"]) {
      html = upsertModule(ensureBase(html), "csv-export", { section: CSV_SECTION, placement: "bottom", script: CSV_SCRIPT });
      applied.push("Added CSV export (copy-ready CSV of tables, inputs and results)");
    }
    if (wants.assumptions) {
      html = upsertModule(ensureBase(html), "assumptions", {
        style: ASSUMPTIONS_STYLE,
        section: ASSUMPTIONS_SECTION,
        placement: "bottom",
        script: ASSUMPTIONS_SCRIPT,
      });
      applied.push("Added an assumptions & methodology panel with a human-in-the-loop checklist");
    }
    if (wants["exec-summary"]) {
      html = upsertModule(ensureBase(html), "exec-summary", { section: SUMMARY_SECTION, placement: "bottom", script: SUMMARY_SCRIPT });
      applied.push("Added a copy-ready executive summary of the headline and key figures");
    }
    if (wants["a11y-text"]) {
      html = upsertModule(html, "a11y-text", { style: A11Y_STYLE });
      applied.push("Made text larger and controls easier to read and tap");
    }
  }

  const nextTheme = detectTheme(moduleText);
  if (nextTheme && !removing) {
    if (nextTheme !== theme) applied.push(`Switched to the ${nextTheme} theme`);
    else applied.push(`Kept the ${nextTheme} theme`);
    theme = nextTheme;
  }

  if (!applied.length) return { app: original, applied: [], unmatched: true };

  const sanitized = sanitizeSandboxHtml(html);
  const validation = validateSandboxHtml(sanitized.html);
  if (!validation.ok || validation.sizeBytes > SANDBOX_MAX_BYTES) {
    skipped.push(...(validation.issues.length ? validation.issues : ["The change would make the app too large."]));
    return { app: original, applied: [], unmatched: false, skipped };
  }

  const next = normalizeSandboxApp({
    ...original,
    title,
    theme,
    html: sanitized.html,
    templateId: original.templateId,
  });
  if (!next) return { app: original, applied: [], unmatched: false, skipped: ["The refined app did not pass the safety checks."] };
  return { app: next, applied, unmatched: false };
}
