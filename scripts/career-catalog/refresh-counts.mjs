#!/usr/bin/env node
// Re-counts every catalog title once and rewrites the bundled fallback
// packages/shared/src/career-catalog/counts-snapshot.json (same shape, keys
// sorted, new checkedAt). The web app's daily cron keeps the database fresh;
// this refreshes the snapshot by hand.
//
//   TREG_TOKEN=... node scripts/career-catalog/refresh-counts.mjs [--dry-run] [--per-minute 60] [--limit N]
//
// Counts: US postings in the last 30 days whose title contains every word of
// the title (Hirebase via treg, free count endpoint). Titles counted are the
// catalog's headlines and alsoPostedAs strings plus any other title already in
// the snapshot, so nothing is dropped and every number carries the new date.
//
// Refuses to write when more than 5% of titles failed. A title that still
// fails after one retry pass keeps its previous number (listed in the output).
// --dry-run prints what would change and writes nothing. --limit counts only
// the first N titles (for a smoke test; implies --dry-run).
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  ROOT,
  SNAPSHOT_PATH,
  buildSnapshot,
  countMany,
  loadCatalogTitles,
  readToken,
  titleKey,
  tooManyFailures,
  utcDay,
  writeJsonAtomic,
} from "./lib.mjs";

function parseArgs(argv) {
  const args = { dryRun: false, perMinute: 60, limit: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--per-minute") args.perMinute = Number(argv[++i]);
    else if (arg === "--limit") args.limit = Number(argv[++i]);
    else if (arg === "--help" || arg === "-h") args.help = true;
    else throw new Error(`unknown argument: ${arg}`);
  }
  if (!Number.isFinite(args.perMinute) || args.perMinute < 1) throw new Error("--per-minute must be a positive number");
  if (args.limit !== null && (!Number.isInteger(args.limit) || args.limit < 1)) throw new Error("--limit must be a positive integer");
  if (args.limit !== null) args.dryRun = true;
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log("usage: node scripts/career-catalog/refresh-counts.mjs [--dry-run] [--per-minute 60] [--limit N]");
    return;
  }
  const token = readToken();
  if (!token) {
    console.error("TREG_TOKEN is not set; nothing counted.");
    process.exitCode = 1;
    return;
  }

  const snapshot = JSON.parse(readFileSync(SNAPSHOT_PATH, "utf8"));
  const seen = new Set();
  let titles = [];
  for (const title of [...loadCatalogTitles(), ...Object.keys(snapshot.counts)]) {
    const key = titleKey(title);
    if (seen.has(key)) continue;
    seen.add(key);
    titles.push(title);
  }
  if (args.limit !== null) titles = titles.slice(0, args.limit);

  const minutes = Math.ceil(titles.length / Math.min(args.perMinute, 90));
  console.log(`counting ${titles.length} titles at ≤${Math.min(args.perMinute, 90)}/min (about ${minutes} min)…`);

  const progress = (_result, done, total) => {
    if (done % 50 === 0 || done === total) console.log(`  ${done}/${total}`);
  };
  const first = await countMany(titles, { token, perMinute: args.perMinute, onResult: progress });
  const byTitle = new Map(first.map((result) => [result.title, result]));
  const retry = first.filter((result) => !result.ok).map((result) => result.title);
  if (retry.length) {
    console.log(`retrying ${retry.length} failed titles once…`);
    for (const result of await countMany(retry, { token, perMinute: Math.min(args.perMinute, 30) })) byTitle.set(result.title, result);
  }

  const failures = [...byTitle.values()].filter((result) => !result.ok);
  const previousByKey = new Map(Object.entries(snapshot.counts).map(([title, count]) => [titleKey(title), count]));
  const counts = args.limit !== null ? { ...snapshot.counts } : {};
  const changes = [];
  const kept = [];
  for (const title of titles) {
    const result = byTitle.get(title);
    const previous = previousByKey.get(titleKey(title));
    if (result?.ok) {
      counts[title] = result.count;
      if (previous !== result.count) changes.push({ title, previous, count: result.count });
    } else if (previous !== undefined) {
      counts[title] = previous;
      kept.push({ title, previous, reason: result?.reason ?? "unknown", status: result?.status });
    }
  }

  changes.sort((a, b) => Math.abs((b.count ?? 0) - (b.previous ?? 0)) - Math.abs((a.count ?? 0) - (a.previous ?? 0)));
  console.log(`\n${titles.length - failures.length} counted, ${failures.length} failed, ${changes.length} changed.`);
  for (const change of changes.slice(0, 40)) {
    console.log(`  ${change.title}: ${change.previous ?? "(new)"} -> ${change.count}`);
  }
  if (changes.length > 40) console.log(`  … ${changes.length - 40} more`);
  for (const failure of failures) {
    console.log(`  FAILED ${failure.title}: ${failure.reason}${failure.status ? ` (HTTP ${failure.status})` : ""}`);
  }
  if (kept.length) console.log(`${kept.length} failed titles would keep their previous number.`);

  if (tooManyFailures(failures.length, titles.length)) {
    console.error(`\nRefusing to write: ${failures.length}/${titles.length} titles failed (more than 5%).`);
    process.exitCode = 1;
    return;
  }

  const next = buildSnapshot({ checkedAt: utcDay(), source: snapshot.source, counts });
  if (args.dryRun) {
    console.log(`\n--dry-run: would write ${Object.keys(next.counts).length} counts checked ${next.checkedAt}; nothing written.`);
    return;
  }
  writeJsonAtomic(SNAPSHOT_PATH, next);
  console.log(`\nwrote ${Object.keys(next.counts).length} counts (checked ${next.checkedAt}) to ${path.relative(ROOT, SNAPSHOT_PATH)}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
