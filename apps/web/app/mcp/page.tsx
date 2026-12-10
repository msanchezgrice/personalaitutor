import type { Metadata } from "next";
import { RemapSiteFooter, RemapSiteHeader } from "@/components/remap/site-chrome";
import { catalogMetadata } from "@/components/roles/metadata";
import { Crumbs, JsonLd } from "@/components/roles/roles-parts";
import { buildRolesIndex, formatCheckedDate, rolesMethodText } from "@/lib/career-catalog/pages";
import { ensureLiveTitleCounts } from "@/lib/career-catalog/live-counts";
import { MCP_ENDPOINT_URL, MCP_SERVER_INFO, MODERN_PROTOCOL_VERSIONS, LATEST_LEGACY_PROTOCOL_VERSION } from "@/lib/mcp/constants";
import { MCP_DEFAULT_RATE_LIMIT } from "@/lib/mcp/rate-limit";
import { BACKGROUND_MAX, LOCATION_MAX, MCP_TOOLS, TITLE_MAX } from "@/lib/mcp/tools";
import { getSiteUrl } from "@/lib/site";
import { LEGAL_CONTACT_EMAIL } from "@/components/legal/legal-types";

export const revalidate = 3600;

const PATH = "/mcp";
const DESCRIPTION =
  "A free, read-only MCP server for AI assistants: job families headed by the titles US employers post, the other titles each job is posted under, and dated posting counts. No account or key.";

export const metadata: Metadata = catalogMetadata({ title: "Job-title MCP server for AI assistants", description: DESCRIPTION, path: PATH });

const CURSOR_CONFIG = JSON.stringify({ mcpServers: { "job-titles": { url: MCP_ENDPOINT_URL } } }, null, 2);

export default async function McpPage() {
  await ensureLiveTitleCounts();
  const index = buildRolesIndex();
  const siteUrl = getSiteUrl();
  const ld = {
    "@context": "https://schema.org",
    "@type": "WebAPI",
    name: MCP_SERVER_INFO.title,
    description: DESCRIPTION,
    url: `${siteUrl}${PATH}`,
    documentation: `${siteUrl}${PATH}`,
    termsOfService: `${siteUrl}/terms`,
    provider: { "@type": "Organization", name: "My AI Skill Tutor", url: siteUrl },
  };

  return (
    <div className="rm">
      <RemapSiteHeader />
      <main id="main" className="rm-page--read">
        <header className="rm-container rm-catalog-hero">
          <Crumbs items={[{ href: "/", label: "Home" }, { href: "/tools", label: "Free tools" }, { label: "MCP server" }]} />
          <h1 className="rm-h1">Job-title MCP server</h1>
          <p className="rm-lede">
            A public, read-only Model Context Protocol server. AI assistants can ask it what a job is called now, how many US postings use that title, and what to
            search for. No account, no key, and nothing sent to it is stored.
          </p>
        </header>

        <section className="rm-container rm-catalog-section" aria-labelledby="mcp-url">
          <h2 className="rm-h3" id="mcp-url">Server URL</h2>
          <pre className="rm-catalog-code" data-testid="mcp-endpoint-url">{MCP_ENDPOINT_URL}</pre>
          <p className="rm-p">
            Streamable HTTP, stateless, POST only. It answers protocol revision {MODERN_PROTOCOL_VERSIONS.join(", ")} (with <code>server/discover</code>) and
            clients that still open with <code>initialize</code> ({LATEST_LEGACY_PROTOCOL_VERSION} and earlier). A browser visit to the URL returns 405; that is
            expected.
          </p>
        </section>

        <section className="rm-container rm-catalog-section" aria-labelledby="mcp-tools">
          <h2 className="rm-h3" id="mcp-tools">The five tools</h2>
          <p className="rm-p">Every tool is read-only and returns readable text plus structured JSON. Every count comes with its check date and the role page to cite.</p>
          <ul className="rm-catalog-search">
            {MCP_TOOLS.map((tool) => (
              <li key={tool.name}>
                <p className="rm-p">
                  <code>{tool.name}</code>: {tool.description}
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section className="rm-container rm-catalog-section" aria-labelledby="mcp-add">
          <h2 className="rm-h3" id="mcp-add">Add it to your assistant</h2>
          <ul className="rm-catalog-search">
            <li>
              <p className="rm-p">
                <strong>Claude</strong>: add a custom connector and paste the server URL. No authentication is needed. In Claude Code:{" "}
                <code>claude mcp add --transport http job-titles {MCP_ENDPOINT_URL}</code>
              </p>
            </li>
            <li>
              <p className="rm-p">
                <strong>ChatGPT</strong> (web): Plugins, then Add custom MCP server. Paste the server URL as the connection and choose No authentication.
              </p>
            </li>
            <li>
              <p className="rm-p">
                <strong>Cursor</strong> and other clients that read an <code>mcp.json</code>:
              </p>
              <pre className="rm-catalog-code">{CURSOR_CONFIG}</pre>
            </li>
          </ul>
        </section>

        <section className="rm-container rm-catalog-section" aria-labelledby="mcp-data">
          <h2 className="rm-h3" id="mcp-data">Data and method</h2>
          <p className="rm-p">
            The server reads the same catalog as the <a href="/roles">job-title index</a>: {index.familyCount} jobs and the {index.titleCount} titles they are
            posted under. {rolesMethodText(index.checkedAt)}
          </p>
          <p className="rm-p">
            A count is a title-word match in one job index on the date shown ({formatCheckedDate(index.checkedAt)} for the newest), not the number of open jobs
            and not a measure of demand. <code>match_background</code> is keyword matching against the catalog, not an assessment of a person. The same data is
            free to download as <a href="/roles.json">JSON</a> and <a href="/roles.csv">CSV</a>.
          </p>
        </section>

        <section className="rm-container rm-catalog-section" aria-labelledby="mcp-limits">
          <h2 className="rm-h3" id="mcp-limits">Limits and privacy</h2>
          <ul className="rm-catalog-search">
            <li>
              <p className="rm-p">
                About {MCP_DEFAULT_RATE_LIMIT.limit} requests per minute per client; past that the server answers 429 with a Retry-After header.
              </p>
            </li>
            <li>
              <p className="rm-p">
                Titles up to {TITLE_MAX} characters, locations up to {LOCATION_MAX}, a work background up to {BACKGROUND_MAX.toLocaleString("en-US")}; request
                bodies up to 64 KB.
              </p>
            </li>
            <li>
              <p className="rm-p">
                Nothing a client sends is stored or logged. The server holds no personal data and reads no cookies. See the <a href="/privacy">privacy policy</a>.
              </p>
            </li>
          </ul>
        </section>

        <section className="rm-container rm-catalog-section" aria-labelledby="support">
          <h2 className="rm-h3" id="support">Support</h2>
          <p className="rm-p">
            A wrong result, a missing title or a question about the server: email <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>.
          </p>
        </section>
      </main>
      <RemapSiteFooter />
      <JsonLd data={ld} />
    </div>
  );
}
