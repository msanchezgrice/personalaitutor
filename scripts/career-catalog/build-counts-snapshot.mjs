#!/usr/bin/env node
// Builds packages/shared/src/career-catalog/counts-snapshot.json from the
// research seed's `counts` table (title -> US postings in the last 30 days).
//
//   node scripts/career-catalog/build-counts-snapshot.mjs [seed.json] [out.json]
//
// Counts are never hand-typed into the catalog; re-run this after the seed
// changes. The daily count job (build spec §5) reads this file as its fallback.
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const seedPath = process.argv[2] ?? path.join(root, "docs/planning/2026-12-10-career-catalog-research/catalog-seed.json");
const outPath = process.argv[3] ?? path.join(root, "packages/shared/src/career-catalog/counts-snapshot.json");

const seed = JSON.parse(readFileSync(seedPath, "utf8"));
if (typeof seed.checkedAt !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(seed.checkedAt)) throw new Error("seed.checkedAt must be YYYY-MM-DD");
if (typeof seed.source !== "string" || !seed.source.trim()) throw new Error("seed.source is required");
if (!seed.counts || typeof seed.counts !== "object") throw new Error("seed.counts is required");

const counts = {};
for (const title of Object.keys(seed.counts).sort((a, b) => a.localeCompare(b))) {
  const value = seed.counts[title];
  if (!Number.isInteger(value) || value < 0) throw new Error(`count for "${title}" is not a non-negative integer`);
  counts[title.trim()] = value;
}

const snapshot = { checkedAt: seed.checkedAt, source: seed.source, counts };
const tmp = `${outPath}.tmp`;
writeFileSync(tmp, `${JSON.stringify(snapshot, null, 2)}\n`);
renameSync(tmp, outPath);
console.log(`wrote ${Object.keys(counts).length} title counts (checked ${seed.checkedAt}) to ${path.relative(root, outPath)}`);
