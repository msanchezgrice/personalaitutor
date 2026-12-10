#!/usr/bin/env node
// Monthly discovery pull (build spec §5): which posted job titles are not in
// the catalog yet? Pulls a capped number of US postings (last 30 days) for a
// few seed title queries from Hirebase via treg, tallies the job titles that
// are not already catalog titles by postings and distinct companies, and (with
// --write) upserts them into career_title_candidates. Nothing is ever
// published into the catalog: a person reviews the candidates.
//
//   node scripts/career-catalog/discover-titles.mjs [--query "AI" ...] [--queries-file f.txt]
//        [--max-results 500] [--max-usd 1] [--min-companies 2] [--days-ago 30]
//        [--dry-run | --write] [--no-call]
//
// COST: hirebase.jobs.search is paid, $0.0015 per job returned (an empty page
// is free). The run pulls at most min(--max-results, --max-usd / 0.0015) jobs;
// the default caps are 500 jobs and $1 (500 jobs = $0.75).
// Default is --dry-run: it calls the provider (spends up to the cap), prints
// the tally and writes nothing. --no-call prints the plan and spends nothing.
// --write needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (service role, server only).
// Unquoted queries match titles that contain every word, in any order.
import { readFileSync } from "node:fs";
import {
  SEARCH_ENDPOINT,
  SEARCH_USD_PER_RESULT,
  loadCatalogTitles,
  mergeCandidates,
  readToken,
  resultCap,
  tallyJobs,
  tregCall,
  utcDay,
} from "./lib.mjs";

const DEFAULT_QUERIES = [
  "AI",
  "automation",
  "agent",
  "LLM",
  "machine learning",
  "data",
  "analytics",
  "operations",
  "enablement",
  "technician",
];
const CANDIDATE_SOURCE = "hirebase via treg (discovery)";
const PAGE_MAX = 100;
const REQUEST_GAP_MS = 1000;

function parseArgs(argv) {
  const args = {
    queries: [],
    maxResults: 500,
    maxUsd: 1,
    minCompanies: 2,
    daysAgo: 30,
    write: false,
    call: true,
    show: 50,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--query") args.queries.push(String(argv[++i] ?? "").trim());
    else if (arg === "--queries-file") {
      for (const line of readFileSync(argv[++i], "utf8").split(/\r?\n/)) if (line.trim() && !line.startsWith("#")) args.queries.push(line.trim());
    } else if (arg === "--max-results") args.maxResults = Number(argv[++i]);
    else if (arg === "--max-usd") args.maxUsd = Number(argv[++i]);
    else if (arg === "--min-companies") args.minCompanies = Number(argv[++i]);
    else if (arg === "--days-ago") args.daysAgo = Number(argv[++i]);
    else if (arg === "--show") args.show = Number(argv[++i]);
    else if (arg === "--write") args.write = true;
    else if (arg === "--dry-run") args.write = false;
    else if (arg === "--no-call") args.call = false;
    else if (arg === "--help" || arg === "-h") args.help = true;
    else throw new Error(`unknown argument: ${arg}`);
  }
  args.queries = args.queries.filter(Boolean);
  if (!args.queries.length) args.queries = DEFAULT_QUERIES;
  for (const [name, value] of [
    ["--max-results", args.maxResults],
    ["--max-usd", args.maxUsd],
    ["--min-companies", args.minCompanies],
    ["--days-ago", args.daysAgo],
  ]) {
    if (!Number.isFinite(value) || value < 0) throw new Error(`${name} must be a non-negative number`);
  }
  if (args.write && !args.call) throw new Error("--write needs a provider call; drop --no-call");
  return args;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function pullJobs(args, cap, token) {
  const jobs = [];
  let pulled = 0;
  const perQuery = Math.max(1, Math.ceil(cap / args.queries.length));
  for (const query of args.queries) {
    let fromQuery = 0;
    for (let page = 1; pulled < cap && fromQuery < perQuery; page += 1) {
      const limit = Math.min(PAGE_MAX, perQuery - fromQuery, cap - pulled);
      if (limit <= 0) break;
      const body = {
        job_titles: [query],
        geo_locations: [{ country: "United States" }],
        days_ago: args.daysAgo,
        limit,
        page,
      };
      const result = await tregCall(SEARCH_ENDPOINT, body, { token });
      if (!result.ok) {
        console.error(`  "${query}" page ${page}: ${result.reason}${result.status ? ` (HTTP ${result.status})` : ""}; skipping the rest of this query`);
        break;
      }
      const pageJobs = Array.isArray(result.json?.jobs) ? result.json.jobs : [];
      // Billing is per job returned; never count more than we asked for against the cap.
      pulled += Math.min(pageJobs.length, limit);
      fromQuery += pageJobs.length;
      jobs.push(...pageJobs.slice(0, limit));
      console.log(`  "${query}" page ${page}: ${pageJobs.length} jobs (total ${pulled}, ~$${(pulled * SEARCH_USD_PER_RESULT).toFixed(4)})`);
      if (pageJobs.length < limit) break;
      await sleep(REQUEST_GAP_MS);
    }
    if (pulled >= cap) break;
  }
  return { jobs, pulled };
}

function supabaseConfig() {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || "";
  if (!url || !key) throw new Error("--write needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
  return { url, headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" } };
}

async function readExisting(titles, config) {
  const existing = new Map();
  for (let i = 0; i < titles.length; i += 50) {
    const list = titles
      .slice(i, i + 50)
      .map((title) => `"${title.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`)
      .join(",");
    const url = `${config.url}/rest/v1/career_title_candidates?select=title,first_seen,times_seen,status&title=in.(${encodeURIComponent(list)})`;
    const response = await fetch(url, { headers: config.headers });
    if (!response.ok) throw new Error(`reading career_title_candidates failed: HTTP ${response.status}`);
    for (const row of await response.json()) existing.set(row.title, row);
  }
  return existing;
}

async function upsertCandidates(rows, config) {
  for (let i = 0; i < rows.length; i += 500) {
    const response = await fetch(`${config.url}/rest/v1/career_title_candidates?on_conflict=title`, {
      method: "POST",
      headers: { ...config.headers, Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(rows.slice(i, i + 500)),
    });
    if (!response.ok) throw new Error(`upserting career_title_candidates failed: HTTP ${response.status}`);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(readFileSync(new URL(import.meta.url), "utf8").split("\n").filter((line) => line.startsWith("//")).join("\n"));
    return;
  }

  const cap = resultCap(args.maxResults, args.maxUsd);
  console.log(`queries: ${args.queries.map((q) => JSON.stringify(q)).join(", ")}`);
  console.log(`cap: ${cap} jobs, at most $${(cap * SEARCH_USD_PER_RESULT).toFixed(4)} (limit $${args.maxUsd}); mode: ${args.write ? "WRITE" : "dry run"}`);

  if (!args.call) {
    console.log("--no-call: nothing requested, nothing spent, nothing written.");
    return;
  }
  if (cap === 0) {
    console.log("cap is 0: nothing to pull.");
    return;
  }
  const token = readToken();
  if (!token) {
    console.error("TREG_TOKEN is not set; nothing requested.");
    process.exitCode = 1;
    return;
  }

  const catalog = loadCatalogTitles();
  const { jobs, pulled } = await pullJobs(args, cap, token);
  const tally = tallyJobs(jobs, catalog).filter((item) => item.companies >= args.minCompanies);

  console.log(`\npulled ${pulled} jobs (~$${(pulled * SEARCH_USD_PER_RESULT).toFixed(4)}); ${tally.length} titles not in the catalog with ≥${args.minCompanies} companies:`);
  for (const item of tally.slice(0, args.show)) {
    console.log(`  ${String(item.postings).padStart(4)} postings  ${String(item.companies).padStart(3)} companies  ${item.title}`);
  }
  if (tally.length > args.show) console.log(`  … ${tally.length - args.show} more`);

  if (!args.write) {
    console.log("\ndry run: nothing written. Re-run with --write to upsert into career_title_candidates.");
    return;
  }
  if (!tally.length) {
    console.log("\nnothing to write.");
    return;
  }
  const config = supabaseConfig();
  const existing = await readExisting(tally.map((item) => item.title), config);
  const rows = mergeCandidates(tally, existing, utcDay(), CANDIDATE_SOURCE);
  await upsertCandidates(rows, config);
  console.log(`\nupserted ${rows.length} rows into career_title_candidates (${rows.filter((row) => row.status === "new").length} with status "new"). Nothing was added to the catalog.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
