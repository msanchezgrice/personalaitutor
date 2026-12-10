I'll pull the current primary docs for the official registry, the Streamable HTTP spec, and the Claude and ChatGPT listing paths, then check the smaller directories and discovery files.

The registry schema and the 2026-07-28 spec revision are the two that decide what a remote server must publish. I'll read those pages in full, then the directory submission docs.

The previous research is incomplete on a few primary pages. I am fetching those sources now, then I will write the full cited answer.

The current MCP revision is **2026-07-28**. It is stateless. The checklist in your question (initialize, `notifications/initialized`, ping, optional session id, a GET stream) is the previous revision, **2025-11-25**. A server that speaks only 2026-07-28 will fail clients that still open with `initialize`. OpenAI’s current custom-MCP page still names that handshake.

Registry metadata is in preview. Publishing proves you control the **name**, not the remote URL.

## 1. Official MCP Registry

Docs: [Publishing remote servers](https://modelcontextprotocol.io/registry/remote-servers), [Quickstart](https://modelcontextprotocol.io/registry/quickstart), [Authentication](https://modelcontextprotocol.io/registry/authentication), [Versioning](https://modelcontextprotocol.io/registry/versioning), [Moderation](https://modelcontextprotocol.io/registry/moderation-policy). Every one of those pages says the registry at [registry.modelcontextprotocol.io](https://registry.modelcontextprotocol.io) is in preview and that breaking changes or data resets may happen before general availability.

The schema URL used by the current docs is `https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json`.

### Remote `server.json`

A remote-only server uses `remotes` and can omit `packages`. The transport string for Streamable HTTP is exactly `"streamable-http"`. `"sse"` is the deprecated transport; publish it only to support old clients. The remote **must** be publicly reachable. Quoted from [Publishing remote servers](https://modelcontextprotocol.io/registry/remote-servers):

> A remote server **MUST** be publicly accessible at its specified URL.
>
> A server with only `remotes` does not need a `packages` entry.

Complete example from that page:

```json
{
  "$schema": "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
  "name": "com.example/acme-analytics",
  "title": "ACME Analytics",
  "description": "Real-time business intelligence and reporting platform",
  "version": "2.0.0",
  "remotes": [
    {
      "type": "streamable-http",
      "url": "https://analytics.example.com/mcp"
    }
  ]
}
```

The quickstart’s remote-only example adds `repository` (`url` plus `"source": "github"`) and uses `name` `io.github.my-username/weather`, `version` `1.0.0`, and `url` `https://weather.example.com/mcp`. Same page: `mcp-publisher init` still emits a `packages` array; replace that array with `remotes`. The registry limits `description` to 100 characters; a longer description fails validation ([quickstart](https://modelcontextprotocol.io/registry/quickstart)).

Optional fields shown in those docs, not required for a public no-auth server: `headers` (name, description, `isRequired`, `isSecret`) and URL `{variables}` with `description`, `isRequired`, `choices`, and `default` ([remote servers](https://modelcontextprotocol.io/registry/remote-servers)). Field-by-field JSON Schema constraints beyond what those pages quote (name regex, icon mime types, `_meta` size) were not re-read from the schema file in this pass. Use the schema URL above rather than a paraphrase.

### Version rules

From [Versioning](https://modelcontextprotocol.io/registry/versioning):

- `version` is required and **must** be unique per publication.
- Once published, the version string and the other metadata cannot be changed.
- Semantic versions are recommended. Any other unique string is allowed.
- The registry parses the string as semver for sorting and marks “latest” when that parse says so. If parsing fails, the version is **always** marked latest. A non-semver string published after semver versions is marked latest even when it would sort earlier.
- Prerelease versions such as `1.2.3-1` sort **before** `1.2.3` and are not marked latest if published after the regular version. Use prereleases when you republish metadata without changing the remote URL.
- Prohibited range-shaped strings: `^1.2.3`, `~1.2.3`, `>=1.2.3`, `<=1.2.3`, `>1.2.3`, `<1.2.3`, `1.x`, `1.2.*`, `1 - 2`, `1.2 || 1.3`.
- Recommended examples on that page: `1.0.0`, `2.1.3-alpha`, `1.0.0-beta.1`, `3.0.0-rc.2`, `2025.11.25`. Allowed with a caution label: `2025.6.18`, `2025.06.18`, `2025-06-18`, `v1.0`.
- For a remote server that has an API version, align them. Their example is server `2.1.0` with URL `https://api.myservice.com/mcp/v2.1`.

### Namespace: DNS versus GitHub

From [Authentication](https://modelcontextprotocol.io/registry/authentication):

| Auth | Name you may publish | Example on that page |
| --- | --- | --- |
| GitHub | `io.github.<username>/*` or `io.github.<orgname>/*` | `io.github.alice/weather-server` |
| Domain (DNS or HTTP) | reverse-DNS `com.example.*/*` | `io.modelcontextprotocol/everything` |

GitHub auth always grants the personal namespace. An organization namespace requires the **Owner** role. Ordinary membership is not enough. Interactive `mcp-publisher login github` **cannot** publish an org namespace: the device flow uses a GitHub App, and those user tokens cannot read org memberships (registry issue [#1468](https://github.com/modelcontextprotocol/registry/issues/1468)). Org publish today is GitHub Actions OIDC or `mcp-publisher login github --token <PAT>`. A classic PAT needs `read:org`. A fine-grained PAT needs Organization permissions → Members → Read-only, and it only sees the org it was created for. The token needs no repository scopes.

**DNS verification.** The TXT record goes on the domain apex (`example.com`), not `_mcp-auth.example.com` or `_mcp-registry.example.com`. A stale apex TXT is tried and fails verification; remove the old one when you rotate keys. Record text:

`v=MCPv1; k=ed25519; p=<base64>` or `v=MCPv1; k=ecdsap384; p=<base64>`

Ed25519 needs OpenSSL 3 or later. macOS system LibreSSL fails with `Algorithm Ed25519 not found`. ECDSA P-384 works on LibreSSL, and that login **must** pass `--algorithm ecdsap384`. Commands, in order, from that page: generate the key, publish the printed TXT, wait for DNS, then `mcp-publisher login dns --domain example.com --private-key <hex>`. Confirm with `dig TXT example.com +short` before login. Google Cloud KMS and Azure Key Vault variants are on the same page.

**HTTP verification.** Same proof line, one line, in a file at `https://<domain>/.well-known/mcp-registry-auth`. This file proves domain control for publishing. It is not a server-discovery document. The registry’s own fetch is `GET` with `Accept: text/plain` and `User-Agent: mcp-registry/1.0`. It must be `200` (redirects are not followed), body at most 4096 bytes, surrounding whitespace ignored, 10-second timeout. The request comes from Google Cloud, so a WAF, geo-block, or broken `AAAA` record can make login fail with `token exchange failed with status 401` even when your own `curl` works. Loopback, private, link-local, and carrier-grade NAT addresses are refused.

**What namespace auth does not prove.** Quoted from [Publishing remote servers](https://modelcontextprotocol.io/registry/remote-servers):

> When you publish, the Registry verifies that you control the namespace in the server `name` … It does **not** verify that you control the remote URL.
>
> Multiple server names can reference the same remote URL. An existing listing does not reserve that URL.

If the URL is on a domain you control, use DNS or HTTP auth so the name and the URL show the same publisher. Consumers should identify records by name and version, not by URL.

### `mcp-publisher` order for a remote-only server

From [Quickstart](https://modelcontextprotocol.io/registry/quickstart). Skip the Node/npm package steps (their Steps 1–2).

1. Install. macOS/Linux one-liner on that page:

```bash
curl -L "https://github.com/modelcontextprotocol/registry/releases/latest/download/mcp-publisher_$(uname -s | tr '[:upper:]' '[:lower:]')_$(uname -m | sed 's/x86_64/amd64/;s/aarch64/arm64/').tar.gz" | tar xz mcp-publisher && sudo mv mcp-publisher /usr/local/bin/
```

Homebrew alternative on the same page: `brew install mcp-publisher`. Check with `mcp-publisher --help`. Commands listed there: `init`, `login`, `logout`, `publish`, `status`, `validate`.

2. `mcp-publisher init`, then replace `packages` with `remotes` as in the example above.
3. Log in with the method that matches the name: `mcp-publisher login github`, or the DNS/HTTP login above.
4. `mcp-publisher publish`. It publishes to `https://registry.modelcontextprotocol.io`.
5. Check: `curl "https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.my-username/weather"`.

`validate` checks `server.json` without publishing. The quickstart narrative does not insert it between login and publish.

### What gets rejected

Publish-time errors quoted from the [quickstart troubleshooting table](https://modelcontextprotocol.io/registry/quickstart):

- `Registry validation failed for package` — package ownership marker missing. This applies when `packages` is present. A remotes-only server skips that check ([remote servers](https://modelcontextprotocol.io/registry/remote-servers)).
- `Invalid or expired Registry JWT token` — run login again.
- `You do not have permission to publish this server` — auth method does not match the namespace. GitHub auth requires `io.github.<you>/`.
- Description longer than 100 characters fails validation (same page).
- Version ranges in the prohibited table above are rejected ([versioning](https://modelcontextprotocol.io/registry/versioning)).
- Re-publishing an existing version is impossible; metadata is immutable after publish (same page).
- HTTP login fails closed on redirect, non-200, body over 4096 bytes, timeout, or a non-public address ([authentication](https://modelcontextprotocol.io/registry/authentication)).

[Moderation policy](https://modelcontextprotocol.io/registry/moderation-policy) (read in full earlier in this research): the registry does not promise moderation; consumers should assume minimal-to-no moderation. It removes illegal content, malware, spam (same server under many names, a marketing-only server, description stuffed with unrelated terms), and non-functioning servers. It does not remove low quality, security vulnerabilities, duplicates that do the same thing, or adult content. Removal sets status `deleted`; metadata stays readable. Appeals are a GitHub issue naming the server. Private servers are not supported. Subregistries, including the GitHub MCP Registry named on that page, have their own policies. The registry terms page was not re-fetched here, so term-by-term prohibitions beyond that moderation page are not quoted.

## 2. Current specification: 2026-07-28

Revision date string: **2026-07-28**. Previous revision **2025-11-25** is the one your checklist describes.

- Changelog (what changed since 2025-11-25): [https://modelcontextprotocol.io/specification/2026-07-28/changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog)
- Streamable HTTP, this revision: [https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http)
- Tools: [https://modelcontextprotocol.io/specification/2026-07-28/server/tools](https://modelcontextprotocol.io/specification/2026-07-28/server/tools)
- Annotations: [https://modelcontextprotocol.io/specification/2026-07-28/schema](https://modelcontextprotocol.io/specification/2026-07-28/schema)
- 2025-11-25 transports: [https://modelcontextprotocol.io/specification/2025-11-25/basic/transports](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)
- 2025-11-25 lifecycle: [https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle)

### What 2026-07-28 removed

Quoted from the [changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog):

> Remove protocol-level sessions and the `Mcp-Session-Id` header.
>
> Make MCP stateless: remove the `initialize` / `notifications/initialized` handshake. Every request now carries its protocol version and client capabilities in `_meta` (`io.modelcontextprotocol/protocolVersion`, `io.modelcontextprotocol/clientCapabilities`).
>
> Add `server/discover`: servers **MUST** implement this RPC.
>
> Remove `ping`, `logging/setLevel`, and `notifications/roots/list_changed`.
>
> All results now carry a required `resultType` field.
>
> Require `ttlMs` and `cacheScope` on results returned by `server/discover`, `tools/list`, `prompts/list`, `resources/list`, `resources/read`, and `resources/templates/list`.

`cacheScope` is `"public"` or `"private"`. `tools/list` should be a stable order and must not vary per connection (same changelog, SEP-2567 and the minor-change list).

### Minimum for a stateless Streamable HTTP server

From the [2026-07-28 transport page](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http), for a server that only implements this revision and exposes tools:

- One HTTPS endpoint that accepts **POST**. Example in the spec: `https://example.com/mcp`.
- Every client JSON-RPC message is its own POST. `Accept` must list `application/json` and `text/event-stream`. The server returns one JSON object or an SSE stream scoped to that request.
- **Origin.** If `Origin` is present and invalid, respond **403**. The body may be a JSON-RPC error with no `id`.
- **Protocol header.** Every POST must include `MCP-Protocol-Version`, and it must equal `_meta["io.modelcontextprotocol/protocolVersion"]`. Mismatch: **400** and JSON-RPC `HeaderMismatch` (`-32020`). Unsupported version: **400** and `UnsupportedProtocolVersionError`. Example header: `MCP-Protocol-Version: 2026-07-28`.
- **Method headers.** `Mcp-Method` on every request. `Mcp-Name` on `tools/call` (the tool name). Missing or mismatched required headers: 400 / `-32020`.
- **Unknown method:** **404** with JSON-RPC `-32601`.
- **GET or DELETE** on the MCP endpoint: a this-revision-only server **should** respond **405**.
- **`Mcp-Session-Id`:** ignore it. Do not mint or echo a session id.
- **`Last-Event-ID`:** ignore it. Streams are not resumable.
- **`server/discover`:** required ([changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog)).
- **`tools/list` and `tools/call`:** required if you expose tools. `tools/list` results must include `resultType`, `ttlMs`, and `cacheScope`.
- A notification POST that you accept returns **202** with an empty body. This revision defines no client-to-server notifications over Streamable HTTP; `notifications/cancelled` is stdio-only. Closing the SSE response stream is cancellation.
- Auth **should** be implemented. For a public read-only server that is a should, not a must. Local servers should bind `127.0.0.1`.

`initialize`, `notifications/initialized`, and `ping` are not part of this revision. The dedicated 2025-11-25 ping request/response page was not fetched in this pass. The lifecycle page links it at [utilities/ping](https://modelcontextprotocol.io/specification/2025-11-25/basic/utilities/ping).

### Your checklist, on the revision it matches (2025-11-25)

Fetched in full from [2025-11-25 transports](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) and [lifecycle](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle):

- The client **must** send `initialize` first, with `protocolVersion`, `capabilities`, and `clientInfo`. If the server supports that version it **must** answer with the same version. After success the client **must** send `notifications/initialized`.
- On HTTP, the client **must** send `MCP-Protocol-Version` on **subsequent** requests (the example is `2025-11-25`), normally the negotiated version. If the header is absent and the server has no other way to know the version, it **should** assume `2025-03-26`. An invalid or unsupported header **must** get **400**.
- Session id is optional. A server **may** return `Mcp-Session-Id` on the initialize response. If it did, the client **must** send it after that. A server that requires one **should** return 400 when it is missing. DELETE of the session **may** be answered with 405.
- GET: the client **may** GET the endpoint to open an SSE stream. The server **must** return `text/event-stream` or **405**.
- Origin: if present and invalid, **must** 403. Same rule as 2026.
- Before the initialize response, the client **should not** send requests other than pings. Before `notifications/initialized`, the server **should not** send requests other than pings and logging.

A 2026-only server that receives old traffic **should** 405 GET/DELETE, ignore `Mcp-Session-Id`, and ignore `Last-Event-ID` ([2026 transport, Backward Compatibility](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http)). Clients that speak both eras try a modern request first and fall back to `initialize` only when a 400 body is empty or is not a recognized modern JSON-RPC error.

Whether Claude’s directory connectors still require `initialize` was **not found** as one official sentence. OpenAI’s current page still says mixed auth uses “the initialize and list tools APIs” with no auth ([Add custom MCP server](https://developers.openai.com/api/docs/guides/custom-mcp-server)). A practical server that must work in ChatGPT today implements 2025-11-25 as well as 2026-07-28. That is an inference from those two pages, not a sentence in the MCP spec.

### Tool result with text and `structuredContent`

From [Tools, 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/server/tools): structured content is any JSON value in `structuredContent` that matches `outputSchema` when one is defined. A tool that returns structured content **should** also return that JSON serialized in a text block. The spec’s weather example:

```json
{
  "jsonrpc": "2.0",
  "id": 5,
  "result": {
    "resultType": "complete",
    "content": [
      {
        "type": "text",
        "text": "{\"temperature\": 22.5, \"conditions\": \"Partly cloudy\", \"humidity\": 65}"
      }
    ],
    "structuredContent": {
      "temperature": 22.5,
      "conditions": "Partly cloudy",
      "humidity": 65
    }
  }
}
```

`resultType: "complete"` is required on this revision ([changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog)). The 2025-11-25 result did not have that field. The `isError` flag is in the tools model; the exact sentence was not in the section fetched here, so it is not quoted.

### Annotations

From [Schema, `ToolAnnotations`](https://modelcontextprotocol.io/specification/2026-07-28/schema). All of these are hints. The page says clients should never make tool-use decisions from annotations received from untrusted servers.

| Field | Default | Meaning on that page |
| --- | --- | --- |
| `title` | none | Human-readable title |
| `readOnlyHint` | `false` | `true` means it does not modify its environment |
| `destructiveHint` | `true` | Meaningful only when `readOnlyHint` is false. `false` means additive updates only |
| `idempotentHint` | `false` | Meaningful only when `readOnlyHint` is false |
| `openWorldHint` | `true` | `true` means an open world of external entities, such as web search |

For your server, set `readOnlyHint: true` on every tool. `destructiveHint` is then not meaningful. Claude’s directory still wants a `title` plus the applicable hint ([submission](https://claude.com/docs/connectors/building/submission)). OpenAI’s directory wants explicit `readOnlyHint`, `openWorldHint`, and `destructiveHint` on every tool, each with a justification ([submission errors](https://developers.openai.com/plugins/deploy/submission-errors)).

## 3. Claude connector directory

Submit at [claude.ai/directory/manage](https://claude.ai/directory/manage): **Submit new**, then **MCP connector**.

- Requirements and portal steps: [Submit a connector](https://claude.com/docs/connectors/building/submission)
- What reviewers test: [Review criteria](https://claude.com/docs/connectors/building/review-criteria)
- Terms: [Software Directory Terms](https://support.claude.com/en/articles/13145338-anthropic-software-directory-terms) and [Policy](https://support.claude.com/en/articles/13145358-anthropic-software-directory-policy)

For a remote server with no login, the submission page says authentication is “OAuth 2.0 if your tools act on a user’s account, or no authentication for public data.” The auth-type matrix (which URL shapes accept `none`) was not re-fetched; the submission page is the source for “no authentication for public data.”

Checklist on that page, before you open the portal:

- Remote `https://` URL. A local server cannot be submitted by itself.
- Every tool has a `title` and `readOnlyHint` or `destructiveHint`. The Tools step flags missing ones.
- Tested in Claude as a custom connector and/or with MCP Inspector. The Test & launch step asks you to confirm every tool was run. Do not put credentials in the portal.
- Listing materials: documentation URL, privacy policy URL, support contact, icon.
- A paid Claude plan (the page says any paid plan; Free cannot submit). Team or Enterprise owner rules are on [Who can submit](https://claude.com/docs/directory/publish). That page was not re-fetched; the submission page points there for plan and role.

Portal steps on the submission page: 1 Connection, 2 Tools, 3 Listing (name ≤ 100, one-liner ≤ 200, description ≤ 2000, 1–5 categories, docs URL, privacy policy URL, support contact, icon, permanent slug), 4 Use cases, 5 Company, 6 Authentication, 7 Data handling, 8 Test & launch, 9 Compliance (seven acknowledgments), 10 Review and submit.

Privacy, quoted carefully. The listing step asks every connector for a privacy policy URL. The sentence “Missing or incomplete privacy policies result in immediate rejection” sits under **Privacy policy for local connectors** (README section, `privacy_policies` in `manifest.json` 0.2+, HTTPS URLs covering collection, use and storage, third-party sharing, retention, and contact). Public documentation is required by publish date. A blog post or help article is enough, and you can share docs privately during review.

Review criteria that apply to a read-only reference server ([review criteria](https://claude.com/docs/connectors/building/review-criteria)):

- No catch-all tool that takes both safe and unsafe HTTP methods. A `method` parameter on one `api_request` tool is rejected.
- A custom query tool must name or link the target API. A fixed-endpoint tool does not.
- Tool names must be 64 characters or fewer (stricter than the protocol’s guidance).
- Descriptions must match behavior and must not contain prompt-injection patterns (instructions to call other tools, hidden or encoded instructions, product promotion).
- Valid calls must succeed. A bare “Internal Server Error” or “Bad Request” fails. Return actionable validation errors and reasonably sized payloads.
- Do not collect conversation data, and do not query Claude memory, history, or files.
- The server must call your own API or an API you legitimately proxy. The MCP domain should match the service.
- Unsupported: money or crypto transfer, and AI image, video, or audio generation. Diagrams, charts, and UI mockups are allowed.

Review timing. Automatic scan, then listed by default as Community. Escalation to Verified is automatic, higher-touch, and slower, with a functional test of each tool. “Some submissions also get a review from a person, and those review times vary with queue volume.” A numeric typical review time was **not found**. Escalations: `mcp-review@anthropic.com`. Statuses: [submission status](https://claude.com/docs/directory/submission-status).

Icon pixel size and file format for a normal connector icon were **not found**. Carousel rules (PNG, width at least 1000px, 3–5 images) apply to MCP Apps, which this server is not ([submission](https://claude.com/docs/connectors/building/submission)).

Users can also paste the URL as a custom connector without directory review. That flow is linked from the submission page as [testing](https://claude.com/docs/connectors/building/testing); the click-path inside Claude was not re-fetched.

## 4. ChatGPT / OpenAI

Three different doors. Dates matter because the product moved.

**Use it yourself, today.** [Connecting custom MCP servers in ChatGPT](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) (help center, “Updated: 13 hours ago” at fetch time on 2026-12-10) and [Add custom MCP server](https://developers.openai.com/api/docs/guides/custom-mcp-server):

- ChatGPT on the web. Business and Enterprise/Edu for workspace publishing. Custom connections are web-only.
- In the current Plugins experience you do **not** turn on Developer Mode first. You acknowledge a risk warning per server.
- Path: [Plugins](https://chatgpt.com/plugins) → plus → **Add custom MCP server** → name, optional description → Connection = public HTTPS MCP URL, or Tunnel → auth → “I understand and want to continue” → **Create as a plugin** → review discovered tools.
- Protocols: SSE and streaming HTTP.
- Auth choices: **OAuth**, **No authentication**, and **OAuth or no authentication**. Mixed mode: “the initialize and list tools APIs use no auth, and tools use OAuth or no auth based on the security schemes set on their tool metadata.”
- Tools without `readOnlyHint` are treated as write actions and ask for confirmation. The page cites [MCP tool annotations](https://modelcontextprotocol.io/legacy/concepts/tools#available-tool-annotations). `search` and `fetch` tools are no longer required.
- Local servers are not connected directly. Use [Secure MCP Tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels).
- The same help article still documents a legacy path: Workspace settings → Apps → Create, or user settings → Apps → Create, then Scan Tools. Drafts are published by an admin under Admin Console → Plugins → Manage Legacy Apps.
- Business: only admins and owners create and publish. Enterprise/Edu: admins can grant “Create plugins with MCPs” via RBAC; only admins and owners publish.
- No geographic restriction is stated. Deep research can use custom apps for read/fetch only.

An older Apps SDK page that tells you to enable Developer Mode under Settings → Apps & Connectors → Advanced was **not re-fetched**. Treat Developer Mode as the legacy path the current help article says you can skip. Third-party posts that name a removal date were not used.

**Public directory.** [Upload and submit your plugin](https://developers.openai.com/plugins/deploy/submission) and [submission errors](https://developers.openai.com/plugins/deploy/submission-errors). Apps are the MCP portion of a plugin.

- Open [platform.openai.com/plugins](https://platform.openai.com/plugins), verified individual or business identity, organization owner or a member with Apps Management Write.
- Upload a ZIP that already contains the remote server. For a new public submission set `extensions["com.openai"].auth.type` on the remote entry in `mcp.json` (Agent Plugins) or `.mcp.json` (Codex) to `"none"`, `"oauth"`, or `"mixed"`. Public remote submissions do not support API keys, fixed bearer tokens, or nonempty server headers.
- Include a stable public HTTPS URL. Complete the domain challenge: the exact token as plain text at `https://<challenge-base-host>/.well-known/openai-apps-challenge`. The host is the MCP hostname or an allowed parent. Paths are ignored.
- Connect, wait for the tool scan, then submit. Review materials: five positive test cases, three negative test cases, a demo-recording URL, release notes. OAuth needs reviewer credentials; `"none"` does not.
- Listing URLs required for remote MCP: website, support, privacy policy, and terms, each HTTPS and at most 1024 characters at final submission. Display name and short description at most 30 characters. Long description at most 4000.
- Every tool needs explicit `readOnlyHint`, `openWorldHint`, and `destructiveHint`, plus a justification for each (`annotations_required`, `justification_required`).
- Skill safety scans can take up to 2 hours. A number for the whole human directory review was **not found**. After publication, hosted tool changes are picked up by a daily scan or an immediate Rescan. Eligible updates go live without a new ZIP. New tools stay unavailable until approved.

The Responses API (`server_url` on an MCP tool) is a different product from the ChatGPT UI. Guide: [tools-connectors-mcp](https://developers.openai.com/api/docs/guides/tools-connectors-mcp). It was not re-fetched; do not treat it as the directory.

## 5. Other directories

**Glama.** [Methodology](https://glama.ai/mcp/methodology): “Glama operates as a superset of that registry. Glama ingests and re-publishes everything in the official registry,” then adds sandbox runs, schema capture, and tool-definition scores. Hosted connectors are indexed by connecting as a client, on a schedule, from IPs listed on Glama’s bot page. Open-source listings require GitHub OAuth by someone with write or admin on the repo. A separate public form for a remote-only server that is not already in the official registry was **not found**. Claim mechanics (`glama.json`, DNS TXT, `/.well-known/glama.json`) appeared in search snippets of Glama admin pages; those pages were not fetched in full, so the exact proof line is **not found** here.

**PulseMCP.** [Submit](https://www.pulsemcp.com/submit), “Last updated: September 3, 2026”: “We are not accepting new MCP server or client submissions right now, and we are not making changes to existing listings.” The same page says to publish to the official registry and that “we will pick it up automatically once we are back.” A search snippet of this URL described a live email ingest; the full page does not. Prefer the full page. Their sub-registry API docs were not re-fetched.

**mcp.so.** [Submit](https://mcp.so/submit) shows a form: repository URL, name, and a **$69** one-time fee, “Publish immediately without review,” plus a verified badge and featured placement. A free path, and any statement that it copies the official registry, were **not found** on that page. Traffic numbers on the page are the site’s own claims.

**Smithery.** [www.smithery.ai/future](https://www.smithery.ai/future) (fetched in full earlier in this research) says that on October 31, 2026 Smithery shut down connection-management (URLs on `run.tools` and `server.smithery.ai`, the API, Connect, Toolbox, accounts, CLI, and SDKs) and “will remain as a public (non-proxied) MCP registry” powered by Arcade.dev, with direct vendor MCP URLs. Today is 2026-12-10, so that shutdown date is in the past. How to submit a new server to the remaining directory, and whether it copies the official registry, were **not found** on that page. Do not use the old `smithery` CLI; the page marks it deprecated.

**Cursor.** [MCP Directory](https://cursor.com/docs/mcp/directory) (search text of that page; a direct fetch of `cursor.com` earlier redirected off-host and was discarded): “Browse featured MCP servers” and “Don't see your MCP server? Open an issue to request it.” The issue URL is **not found** in that text. Whether the directory copies the official registry was **not found**. Community browsing is also described at [cursor.directory](https://cursor.com/docs/mcp) via the MCP docs page. Install links for a user’s own `mcp.json` are [documented](https://cursor.com/docs/mcp/install-links) and are not a directory submission. Marketplace plugin submission is a different program ([plugins](https://cursor.com/docs/plugins)); that page was not re-fetched.

**VS Code / GitHub.** An official form to submit a remote server into the VS Code marketplace was **not found** in this pass. Prior research on [VS Code MCP servers](https://code.visualstudio.com/docs/agent-customization/mcp-servers) describes how a user browses (GitHub Feed, MCP: Browse MCP Servers), not how a publisher applies. The [moderation policy](https://modelcontextprotocol.io/registry/moderation-policy) names the GitHub MCP Registry as a downstream subregistry with its own, stricter, moderation. A community GitHub discussion that says “publish to the official registry, then ask for manual onboarding” was not re-fetched; treat that procedure as **not found** in an official doc. Publishing is `mcp-publisher`, not a pull request ([quickstart](https://modelcontextprotocol.io/registry/quickstart)).

## 6. Discovery files

| Thing | What it is | Source |
| --- | --- | --- |
| `server/discover` | A real MCP **method** in revision 2026-07-28. Servers must implement it. It is not a file on your website. | [Changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog) |
| `/.well-known/mcp-registry-auth` | A real registry **domain-proof** file. One proof line. Not server discovery. | [Authentication](https://modelcontextprotocol.io/registry/authentication) |
| `/.well-known/openai-apps-challenge` | A real OpenAI **directory** domain challenge. The token is shown in their portal. Not an MCP discovery file. | [Plugin submission](https://developers.openai.com/plugins/deploy/submission) |
| MCP Server Cards, SEP-2127 | **Final, Extensions Track** SEP, created 2026-01-21. Optional. Cards may live at any unreserved URI. The recommended location is `<streamable-http-url>/server-card`. Domain discovery is an AI Catalog at `/.well-known/ai-catalog.json`, which may link to or embed cards. Cards omit tools, resources, and prompts. The wire schema lives in [experimental-ext-server-card](https://github.com/modelcontextprotocol/experimental-ext-server-card), not in the core spec. `docs/discovery.md` was not fetched, so media type and CORS normative text are **not found** here. | [SEP-2127](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/seps/2127-mcp-server-cards.md) |
| `llms.txt` | A **proposal** (the site calls it “v2.1 of the proposal”), a Markdown index at the site root or a subpath. It explicitly rejects `/.well-known/` as its location. It is not an IETF, W3C, or MCP standard, and it is not an MCP server advertisement. MCP’s own docs publish one as a documentation index. | [llmstxt.org](https://llmstxt.org/) (fetched in full earlier in this research) |
| A2A agent card | A **different protocol**. Putting `/.well-known/agent-card.json` on your site does not list an MCP server. The current A2A specification body was **not fetched**, so required fields and the exact well-known filename for v1.0 are **not found** here. Historical pointers from prior research: [v0.2.0](https://a2a-protocol.org/v0.2.0/specification/) used `/.well-known/agent.json`; [v0.3.0](https://a2a-protocol.org/v0.3.0/specification/) moved to `/.well-known/agent-card.json`. Those two pages were not re-fetched. | not found for the current required field list |
| `/.well-known/mcp.json`, `/.well-known/mcp/server-card.json`, `/.well-known/mcp/server-cards.json` | **Folklore** as a standard. SEP-2127 does not name those paths. One site, [specification.website](https://specification.website/mcp/), publishes `/.well-known/mcp/server-card.json` as its own choice. That does not make the path a standard. | [SEP-2127](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/seps/2127-mcp-server-cards.md) |
| `/.well-known/glama.json` | Glama’s own claim proof, if their admin UI asks for it. Not an MCP standard. Exact format **not found** (claim page not fetched in full). | [Glama methodology](https://glama.ai/mcp/methodology) covers indexing, not this file |

SEP-2127 also says that if a card and a live `server/discover` disagree, clients should prefer `server/discover`.

## 7. Five public read-only servers worth copying

Four have a primary page that states the public URL, no authentication, and the tool names. A fifth reference-data server with that same evidence and a similarly small tool list was **not found** in the pages fetched. Hugging Face’s server includes write tools and a token for Spaces ([Hub MCP](https://huggingface.co/docs/hub/agents-mcp)). Context7’s docs say the MCP tools use the same API key as the REST API, with a separate OAuth plugin path ([API guide](https://context7.com/docs/api-guide), [Claude Code client](https://context7.com/docs/clients/claude-code)), so it is not a no-login server. Cloudflare’s docs server URL `https://docs.mcp.cloudflare.com/mcp` is on [Cloudflare’s server list](https://developers.cloudflare.com/agents/model-context-protocol/cloudflare/servers-for-cloudflare/); the tool names were **not found** there.

**1. arXiv papers.** [README](https://github.com/cyanheads/arxiv-mcp-server/blob/main/README.md). Public Streamable HTTP: `https://arxiv.caseyjhand.com/mcp`. The README says “Read-only, no authentication required.” Default `MCP_AUTH_MODE=none`, `MCP_SESSION_MODE=stateless`.

Tools: `arxiv_search_papers`, `arxiv_get_metadata`, `arxiv_read_paper`, `arxiv_list_categories`.

Copy the static taxonomy tool. `arxiv_list_categories` lets the model discover valid filter values. Misses come back as typed `not_found` reasons (`not_in_arxiv`, `version_not_served`, and others) instead of one generic error.

**2. Wikidata.** [README](https://github.com/cyanheads/wikidata-mcp-server/blob/main/README.md). Public: `https://wikidata.caseyjhand.com/mcp`. “No API key required.” Default auth `none`, session mode `stateless`. SPARQL is SELECT-only; updates are rejected before the request is sent.

Tools: `wikidata_search_entities`, `wikidata_get_entity`, `wikidata_get_labels`, `wikidata_get_statements`, `wikidata_get_sitelinks`, `wikidata_sparql_query`, `wikidata_resolve_external_id`.

Copy the batch-label tool and the outline-instead-of-dump behavior. `wikidata_get_labels` takes up to 500 ids. An entity that is too large returns an outline and a `retrieval_notice` that names the next call, rather than a truncated blob.

**3. Microsoft Learn.** [Overview](https://learn.microsoft.com/en-us/training/support/mcp) and [developer reference](https://learn.microsoft.com/en-us/training/support/mcp-developer-reference). Endpoint: `https://learn.microsoft.com/api/mcp`. Streamable HTTP. “There's no authentication required.” A browser GET may return 405; that is expected. Public, no charge. The reference says the tool list can change and deliberately omits request and response schemas, so call `tools/list`.

Tools named on that page: `microsoft_docs_search`, `microsoft_docs_fetch`, `microsoft_code_sample_search`.

Copy the split between search and fetch. Search returns passages; fetch takes a URL from search and returns the page. Descriptions of parameters and chunk sizes on third-party copies were not used.

**4. DeepWiki.** [Devin docs](https://docs.devin.ai/work-with-devin/deepwiki-mcp). “Free, remote, no-authentication-required.” Recommended URL: `https://mcp.deepwiki.com/mcp`. Base URL: `https://mcp.deepwiki.com/`.

Tools: `read_wiki_structure`, `read_wiki_contents`, `ask_wiki_question`. The docs say `ask_question` is still accepted and is no longer listed.

Copy the three-step shape: list the topics, read one topic, then ask a question. That is the same shape as “list job-title families, read one family, build the search link,” and it stays at three tools.

**5. Not found.** No fifth public read-only reference-data server was confirmed from its own docs with a URL, no login, and a short complete tool list. [specification.website](https://specification.website/mcp/) is close (`https://mcp.specification.website/mcp`, no authentication, stateless, 2026-07-28, and it still answers `initialize` for older revisions), but its tool table includes `report_feedback`, which opens a GitHub issue, so it is not read-only. Its read tools are `search`, `list_topics`, `get_topic`, `get_checklist`, `get_categories`, and `get_changes`. Copy `get_categories` plus `get_changes` if you ignore the write tool: a counts endpoint, and a “what changed since date” endpoint so clients do not re-read the whole list.

## What to ship for this job-title server

Publish `com.<your-domain>/job-titles` (or the GitHub form) with `"type": "streamable-http"` and the public URL, using the command order in section 1. Serve **both** 2025-11-25 (initialize, then `notifications/initialized`, protocol header after that, GET returns 405 if you have no SSE stream, no session id) **and** 2026-07-28 (`server/discover`, per-request `_meta` and `MCP-Protocol-Version`, `Mcp-Method` / `Mcp-Name`, `resultType` / `ttlMs` / `cacheScope` on `tools/list`, ignore session headers, 405 on GET). Set `readOnlyHint: true`, `destructiveHint: false`, and `openWorldHint` explicitly, with a one-line justification stored for the OpenAI form. Keep the tool count small: list families, get one family with counts, build the exact-title search link. Put a privacy policy and a docs URL up before either directory submission. Optional and non-standard: a server card at `<your-mcp-url>/server-card` and a link from `/.well-known/ai-catalog.json` ([SEP-2127](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/seps/2127-mcp-server-cards.md)).
