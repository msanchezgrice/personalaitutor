# Directory listings: text to paste

Server URL: `https://www.myaiskilltutor.com/api/mcp` (no authentication). Registry name: `com.myaiskilltutor/job-titles`.
All five tools were run on the live server on 2026-12-10 under both protocol versions (2025-11-25 and 2026-07-28) and answered without error.

## Shared answers

| Field | Value |
|---|---|
| Name | Job Titles Employers Post |
| One-liner | Look up what US employers call a job today: posted titles, other names for the same work, dated counts and job search links. |
| Documentation URL | https://www.myaiskilltutor.com/mcp |
| Privacy policy URL | https://www.myaiskilltutor.com/privacy |
| Terms URL | https://www.myaiskilltutor.com/terms |
| Support | support@myaiskilltutor.com (web: https://www.myaiskilltutor.com/mcp#support) |
| Company | My AI Skill Tutor, https://www.myaiskilltutor.com |
| Icon | `docs/mcp/chatgpt-plugin/assets/logo.png` (512 x 512 PNG) |
| Slug | `job-titles` |
| Categories | Productivity; Education or Research; Business (pick what the portal offers, up to five) |

**Description** (580 characters):

> Look up what US employers call a job today. The server reads a public catalog of job families: the titles each job is posted under, other titles for the same work, dated posting counts, how older résumé tasks are worded in postings now, and ready-made LinkedIn, Indeed and Google job searches. Ask it to translate an old job title, match a work background to job families, or build search links for a title in one city. It is read-only, needs no account, and stores nothing it is sent. Counts are title-word matches in one job index on the date shown, not the number of open jobs.

## Claude connector directory (claude.ai/directory/manage, Submit new, MCP connector)

1. **Connection**: paste the server URL. One URL for everyone.
2. **Tools**: nothing to enter. Five tools, all read-only, each with a title.
3. **Listing**: the table above.
4. **Use cases**:
   - Translate an old or internal job title into the titles employers post now.
   - Match a description of past work to job families, with the matched terms shown.
   - Read one job family: posted titles with dated counts, how tasks are worded in postings now, expected tools.
   - Build LinkedIn, Indeed and Google job searches for a title, optionally in one place.
   - What users need first: nothing. No account, plan or setup.
   - Reads or writes: reads only.
5. **Company**: the table above. Primary contact: the owner's email.
6. **Authentication**: not required. Public data.
7. **Data handling**: the API is our own (first party), served from the same domain as the site. No personal health data. No sponsored content.
8. **Test and launch**: every tool was run (see the top of this file). No credentials exist.
9. **Compliance**: seven acknowledgments, the owner ticks them. Facts that bear on them: first-party API only; no financial transactions; no image, audio or video generation; tool descriptions hold no instructions to the model; the server collects no conversation data and stores nothing it is sent; documentation is public at /mcp.
10. **Review and submit**: the owner submits.

## ChatGPT / OpenAI directory (platform.openai.com/plugins)

Package: `docs/mcp/job-titles-chatgpt-plugin.zip` (source in `docs/mcp/chatgpt-plugin/`). It holds `plugin.json`, `mcp.json` (one remote server, auth type `none`), the logo, one short usage skill, five positive and three negative test cases, and release notes.

Still needed from the owner:

1. Developer identity check at platform.openai.com/settings/organization/general: under Verifications, press Start next to Individual (or Business). On 2026-12-10 the organisation showed "Verified", yet the upload still asked for a verified developer identity, and both Start buttons were still offered.
2. Upload the ZIP (Upload new or existing plugin, pick the verified developer identity, Upload plugin).
3. The portal shows a domain token. The address `https://www.myaiskilltutor.com/.well-known/openai-apps-challenge` is live (since 2026-12-10) and answers with whatever the Vercel production setting `OPENAI_APPS_CHALLENGE` holds, as plain text; it is a 404 until that is set. Set the token there, redeploy, then press Verify Domain.
4. A short screen recording of the five test prompts running in ChatGPT, at a link reviewers can open. Add it under Review details.
5. Tick the policy attestations and submit.

Not verified: whether the portal accepts this exact manifest. The field names come from OpenAI's submission and error pages read on 2026-12-10; the upload validator lists anything it rejects (Copy issues), and those are quick to fix.

**Annotation justifications** (the same for all five tools):

- readOnlyHint true: every tool only reads a fixed catalog and its posting counts; nothing is created, changed or sent.
- destructiveHint false: no tool modifies or deletes anything.
- openWorldHint false: tools read only this site's own catalog; they do not call or search other services. Search links are built as text and not fetched.
