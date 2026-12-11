import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, test, vi } from "vitest";
import React from "react";

(globalThis as { React?: typeof React }).React = React;
vi.mock("@/lib/career-catalog/live-counts", () => ({ ensureLiveTitleCounts: vi.fn(async () => ({ source: "snapshot", applied: 0 })) }));

import { renderToStaticMarkup } from "../../apps/web/node_modules/react-dom/server.node.js";
import McpPage from "@/app/mcp/page";
import { MCP_ENDPOINT_URL, MCP_SERVER_INFO } from "@/lib/mcp/constants";
import { MCP_TOOL_NAMES } from "@/lib/mcp/tools";
import { liveFamilies } from "@/lib/career-catalog/pages";
import { LANDING_PRICING } from "@/components/landing/landing-content";

const root = path.resolve(__dirname, "../..");
const read = (relative: string) => readFileSync(path.join(root, relative), "utf8");
const ENDPOINT = "https://www.myaiskilltutor.com/api/mcp";

describe("discovery files", () => {
  test("/llms.txt and /agents.md name the endpoint, the tools and the citation rule", () => {
    const llms = read("apps/web/public/llms.txt");
    const agents = read("apps/web/public/agents.md");
    for (const file of [llms, agents]) {
      expect(file).toContain(ENDPOINT);
      expect(file).toContain("/roles.json");
      expect(file).toContain("/roles.csv");
      for (const name of MCP_TOOL_NAMES) expect(file).toContain(name);
    }
    expect(llms).toContain("https://www.myaiskilltutor.com/mcp");
    expect(agents).toMatch(/not.*open jobs/);
    expect(agents).toContain("check date");
    expect(agents).not.toContain("No API keys or MCP server are exposed");
  });

  test("/llms.txt describes the live product, not the old fixed catalog", () => {
    const llms = read("apps/web/public/llms.txt");
    // Same counting and citation rules as agents.md.
    expect(llms).toMatch(/not the number of open jobs and not a measure of demand/);
    expect(llms).toContain("Do not add counts from different titles together");
    expect(llms).toContain("do not present a trend unless two dated counts are shown");
    expect(llms).toContain("Cite the role page URL (https://www.myaiskilltutor.com/roles/{id}) and the check date");
    // The family count and the price follow the catalog and the landing page.
    expect(llms).toContain(`${liveFamilies().length} job families`);
    expect(llms).toContain(`${LANDING_PRICING.paid.title} (${LANDING_PRICING.paid.price} one-time for 90 days)`);
    expect(llms).toContain("/careers-after");
    expect(llms).toContain("/tools/job-title-translator");
    expect(llms).toContain("Generation time: usually 10 to 30 seconds.");
    // Retired descriptions.
    expect(llms).not.toContain("fixed catalog of AI-era roles");
    expect(llms).not.toMatch(/one new job title, two alternates/);
    expect(llms).not.toMatch(/shows their new title, their skill translations/);
    expect(llms).toContain("never shows their previous job title");
  });

  test("no folklore discovery files and no new agent card for MCP", () => {
    const wellKnown = path.join(root, "apps/web/public/.well-known");
    expect(readdirSync(wellKnown).sort()).toEqual(["agent-card.json", "ai-agent.json"]);
  });

  test("docs/mcp/server.json matches the registry fields and the live constants", () => {
    const server = JSON.parse(read("docs/mcp/server.json"));
    expect(server.$schema).toBe("https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json");
    expect(server.name).toMatch(/^[a-zA-Z0-9.-]+\/[a-zA-Z0-9._-]+$/);
    expect(server.name).toBe(MCP_SERVER_INFO.name);
    expect(server.name.startsWith("com.myaiskilltutor/")).toBe(true);
    expect(server.version).toBe(MCP_SERVER_INFO.version);
    expect(server.description.length).toBeGreaterThan(0);
    expect(server.description.length).toBeLessThanOrEqual(100);
    expect(server.title.length).toBeLessThanOrEqual(100);
    expect(server.remotes).toEqual([{ type: "streamable-http", url: MCP_ENDPOINT_URL }]);
    expect(MCP_ENDPOINT_URL).toBe(ENDPOINT);
    expect(server.packages).toBeUndefined();
  });

  test("the /mcp page renders the endpoint, every tool and the method", async () => {
    const html = renderToStaticMarkup(await McpPage());
    expect(html).toContain(ENDPOINT);
    for (const name of MCP_TOOL_NAMES) expect(html).toContain(name);
    expect(html).toContain("not the number of open jobs");
    expect(html).toContain("claude mcp add --transport http job-titles");
    expect(html).not.toContain("undefined");
  });

  test("proxy and sitemap list the public paths", () => {
    const proxy = read("apps/web/proxy.ts");
    expect(proxy).toContain('"/api/mcp"');
    expect(proxy).toContain('"/mcp"');
    expect(read("apps/web/app/sitemap.ts")).toContain("${appBaseUrl}/mcp`");
  });
});
