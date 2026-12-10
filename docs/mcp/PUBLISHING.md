# Publishing the job-title MCP server (owner steps)

The server is live once the app deploys: `https://www.myaiskilltutor.com/api/mcp` (docs page `/mcp`). Listing it in directories needs the owner's accounts, so nothing below has been done. Sources are the pages cited in `docs/planning/2026-12-10-career-catalog-research/sources/grok-3/mcp_listing.md`, checked against modelcontextprotocol.io on 2026-12-10.

## 0. Before any submission

1. Deploy, then check the live endpoint:
   ```bash
   curl -s https://www.myaiskilltutor.com/api/mcp \
     -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
     -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"check","version":"1"}}}'
   curl -s https://www.myaiskilltutor.com/api/mcp \
     -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
     -H 'MCP-Protocol-Version: 2026-07-28' -H 'Mcp-Method: tools/list' \
     -d '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28"}}}'
   ```
2. Run every tool once from MCP Inspector (`npx @modelcontextprotocol/inspector`, transport "Streamable HTTP", the URL above). Both directories ask you to confirm this.
3. Docs URL: `https://www.myaiskilltutor.com/mcp`. Privacy policy: `https://www.myaiskilltutor.com/privacy`. Terms: `https://www.myaiskilltutor.com/terms`. Consider adding one sentence to the privacy policy that the MCP endpoint stores and logs nothing it is sent (the `/mcp` page says so already).
4. Have an icon ready (the directory pages fetched did not state a size or format for a normal connector icon).

## 1. Official MCP Registry (registry.modelcontextprotocol.io, in preview)

File: `docs/mcp/server.json` (name `com.myaiskilltutor/job-titles`, version `1.0.0`, remote `streamable-http`). The name is reverse-DNS, so you prove control of `myaiskilltutor.com` with DNS or HTTP, not GitHub.

1. Install the publisher: `brew install mcp-publisher` (or the release tarball from github.com/modelcontextprotocol/registry). Check: `mcp-publisher --help`.
2. Make a key. macOS LibreSSL has no Ed25519, so use ECDSA P-384 (or install OpenSSL 3 and use Ed25519). Follow the key-generation commands on https://modelcontextprotocol.io/registry/authentication; they print the proof line `v=MCPv1; k=ecdsap384; p=<base64>` and the private key in hex. Keep the private key out of the repo.
3. Prove the domain, one of:
   - **DNS**: add the proof line as a TXT record on the apex `myaiskilltutor.com` (not a subdomain). Check with `dig TXT myaiskilltutor.com +short`. Then
     `mcp-publisher login dns --domain myaiskilltutor.com --private-key <hex> --algorithm ecdsap384`
   - **HTTP**: serve the proof line as plain text at `https://myaiskilltutor.com/.well-known/mcp-registry-auth` with status 200 and no redirect. Note the apex currently redirects to `www`, and the registry does not follow redirects, so DNS is the simpler choice. Then `mcp-publisher login http --domain myaiskilltutor.com --private-key <hex> --algorithm ecdsap384` (flags assumed to match the DNS login; confirm with `mcp-publisher login --help`).
4. From `docs/mcp/`: `mcp-publisher validate`, then `mcp-publisher publish`.
5. Check: `curl "https://registry.modelcontextprotocol.io/v0.1/servers?search=com.myaiskilltutor/job-titles"`.
6. Published versions are immutable. To change metadata later, bump `version` (for example `1.0.1`) and publish again.

Directories that copy the official registry (Glama says it does; PulseMCP says it will when it reopens) pick the listing up from there.

## 2. Claude connector directory

1. Go to https://claude.ai/directory/manage, "Submit new", "MCP connector" (needs a paid Claude plan).
2. Connection: the server URL. Authentication: none (public data).
3. Tools: the portal reads them. Every tool has a `title` and `readOnlyHint: true`.
4. Listing: name, one-liner, description, 1-5 categories, docs URL, privacy policy URL, support contact, icon, slug.
5. Test and launch: confirm every tool was run (step 0.2). Do not put credentials in the portal.
6. Status and escalations: https://claude.com/docs/directory/submission-status, `mcp-review@anthropic.com`.

Anyone can also add the URL as a custom connector without a directory listing.

## 3. ChatGPT / OpenAI

- **Use it now**: ChatGPT on the web, Plugins, "+", "Add custom MCP server", connection = the server URL, authentication = No authentication, then create.
- **Public directory**: https://platform.openai.com/plugins (verified identity; organization owner or Apps Management Write). Upload a ZIP with the remote server entry in `mcp.json` and `extensions["com.openai"].auth.type = "none"`. Complete the domain challenge by serving the token they show at `https://www.myaiskilltutor.com/.well-known/openai-apps-challenge` (plain text). Provide website, support, privacy and terms URLs, a display name and short description of at most 30 characters, five positive and three negative test cases, a demo recording URL and release notes.
- OpenAI asks for a justification for each tool annotation. Use `ANNOTATION_JUSTIFICATIONS` in `apps/web/lib/mcp/tools.ts`:
  - readOnlyHint true: every tool only reads a fixed catalog and its posting counts; nothing is created, changed or sent.
  - destructiveHint false: no tool modifies or deletes anything.
  - openWorldHint false: tools read only this site's own catalog; search links are built as text and not fetched.

## Not done on purpose

- No `/.well-known/mcp.json` or similar files: not a standard.
- No MCP server card at `/api/mcp/server-card`: the card format (SEP-2127, `experimental-ext-server-card`) is still marked experimental and pre-release.
- No new A2A agent card for the MCP server: different protocol. The existing `/.well-known/agent-card.json` was left as it was.
