import { readFileSync } from "node:fs";
import React from "react";

import path from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

/**
 * The employer talent directory, detail page and API are public. They show
 * the same title as the learner's public page, never profile.headline (the
 * legacy intake fills it with the person's old job title).
 */

const OLD_TITLE = "Senior Payroll Clerk At Old Company";

const { mapTitle } = vi.hoisted(() => ({ mapTitle: { value: "Operations Manager" as string | null } }));

const PROFILE_ROW = {
  id: "prof_talent_1",
  handle: "sample-builder",
  full_name: "Sample Builder",
  headline: OLD_TITLE,
  career_path_id: null,
  published: true,
  tools: ["Zapier"],
  goals: ["find_new_role"],
  social_links: {},
  updated_at: "2026-12-10T00:00:00.000Z",
  bio: "",
  email: "sample@example.com",
};

function chain(rows: unknown[]) {
  const result = { data: rows, error: null };
  const proxy: Record<string, unknown> = {};
  for (const method of ["select", "eq", "in", "order", "limit", "neq", "is", "gte", "lte", "not", "or", "filter"]) {
    proxy[method] = () => proxy;
  }
  proxy.maybeSingle = async () => ({ data: rows[0] ?? null, error: null });
  proxy.single = async () => ({ data: rows[0] ?? null, error: null });
  proxy.then = (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) => Promise.resolve(result).then(resolve, reject);
  return proxy;
}

vi.mock("../../apps/web/node_modules/@supabase/supabase-js", () => ({
  createClient: () => ({
    from: (table: string) => chain(table === "learner_profiles" ? [PROFILE_ROW] : []),
  }),
}));

vi.mock("@/lib/proof/website-store", () => ({ getProofWebsiteConfig: async () => null }));
vi.mock("@/lib/proof/site-store", () => ({ getProofSite: async () => null }));
vi.mock("@/lib/career-map/store", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    getLatestCareerMapForProfile: async () =>
      mapTitle.value ? { map: { primary: { title: mapTitle.value, postedTitle: mapTitle.value } } } : null,
  };
});
vi.mock("@/lib/proof/website-page-data", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, careerMapPostedTitle: (map: { primary?: { postedTitle?: string } } | null) => map?.primary?.postedTitle ?? null };
});

import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import { runtimeGetTalentByHandle, runtimeListTalent } from "@/lib/runtime";
import TalentDetailPage, { generateMetadata as talentMetadata } from "../../apps/web/app/employers/talent/[handle]/page";
import TalentListPage from "../../apps/web/app/employers/talent/page";
import EmployersPage from "../../apps/web/app/employers/page";
import { GET as talentApi } from "../../apps/web/app/api/employers/talent/route";

describe("talent surfaces never show the old title", () => {
  const originalEnv = { ...process.env };
  beforeEach(() => {
    process.env = {
      ...originalEnv,
      PERSISTENCE_MODE: "supabase",
      SUPABASE_URL: "https://example.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "test-service-role",
      INCLUDE_SYNTHETIC_TALENT: "false",
    };
    mapTitle.value = "Operations Manager";
  });
  afterEach(() => {
    process.env = { ...originalEnv };
  });

  test("the directory card uses the public title", async () => {
    const list = await runtimeListTalent({ realOnly: true });
    const card = list.find((entry) => entry.handle === "sample-builder");
    expect(card?.role).toBe("Operations Manager");
    expect(JSON.stringify(list)).not.toContain(OLD_TITLE);
  });

  test("the detail record uses the public title", async () => {
    const candidate = await runtimeGetTalentByHandle("sample-builder");
    expect(candidate?.role).toBe("Operations Manager");
    expect(JSON.stringify(candidate)).not.toContain(OLD_TITLE);
  });

  test("with no public title the role is a non-title fallback, never the headline", async () => {
    mapTitle.value = null;
    const list = await runtimeListTalent({ realOnly: true });
    const candidate = await runtimeGetTalentByHandle("sample-builder");
    for (const role of [list[0]?.role, candidate?.role]) {
      expect(role).toBeTruthy();
      expect(role).not.toBe(OLD_TITLE);
    }
    expect(JSON.stringify([list, candidate])).not.toContain(OLD_TITLE);
  });

  (globalThis as { React?: unknown }).React = React;
  test("the talent pages, their <title> and the talent API never print the old title", async () => {
    const params = Promise.resolve({ handle: "sample-builder" });
    const meta = await talentMetadata({ params });
    expect(String(meta.title)).toContain("Operations Manager");
    expect(JSON.stringify(meta)).not.toContain(OLD_TITLE);
    const detail = renderToStaticMarkup(await TalentDetailPage({ params }));
    expect(detail).toContain("Operations Manager");
    const list = renderToStaticMarkup(await TalentListPage({ searchParams: Promise.resolve({}) } as never));
    const home = renderToStaticMarkup(await EmployersPage({} as never));
    const api = await (await talentApi({ nextUrl: new URL("http://localhost/api/employers/talent") } as never)).text();
    for (const surface of [detail, list, home, api]) expect(surface).not.toContain(OLD_TITLE);
    expect(api).toContain("Operations Manager");
  });

  test("no talent code path passes profile.headline to the role label", () => {
    const src = readFileSync(path.resolve(process.cwd(), "apps/web/lib/runtime.ts"), "utf8");
    const talent = src.slice(src.indexOf("export async function runtimeListTalent"), src.indexOf("export async function runtimeCreateEmployerLead"));
    expect(talent).not.toMatch(/headline:\s*profile\.headline/);
  });
});
