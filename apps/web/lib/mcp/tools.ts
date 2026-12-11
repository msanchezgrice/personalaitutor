import {
  CAREER_FIELDS,
  COUNTS_SNAPSHOT,
  LEGACY_CAREER_MAP_TITLES,
  findFamilyByTitle,
  getTitleCount,
  isOfferable,
  isThin,
  normalizeTitle,
  resolveFamilyId,
  scoreFamilies,
  type CareerRoleFamily,
} from "@aitutor/shared";
import {
  REACH_LABELS,
  buildIndeedAnyTitleQuery,
  buildRolePageView,
  buildTitleSearches,
  familyTitle,
  fieldLabel,
  formatCheckedDate,
  liveFamilies,
  postedCountViews,
  roleUrl,
} from "@/lib/career-catalog/pages";
import { MCP_SITE_URL } from "./constants";
import { validateJson, type JsonSchema } from "./schema";

/**
 * The five read-only tools of the public MCP server (build spec §8). Every
 * tool is deterministic over the catalog and the posting counts: no model
 * call, no database write, nothing typed is stored or logged. The caller
 * (./protocol.ts) awaits ensureLiveTitleCounts() before calling a tool, so
 * counts read here are the newest available.
 */

// ---------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------

export const TITLE_MAX = 120;
export const BACKGROUND_MAX = 4000;
export const LOCATION_MAX = 80;
export const QUERY_MAX = 120;
export const LIST_DEFAULT_LIMIT = 50;
export const LIST_MAX_LIMIT = 100;
export const MATCH_DEFAULT_LIMIT = 5;
export const MATCH_MAX_LIMIT = 10;
/**
 * A "closest" family for a title we do not have must score at least this much
 * with the catalog scorer. One specific multi-word phrase (weight 3) clears it;
 * a single generic word ("manager") does not, so low-evidence guesses are not made.
 */
export const CLOSEST_MIN_SCORE = 3;

export const LINKEDIN_NOTE =
  "LinkedIn links are quoted keyword searches (keywords=\"<title>\", last 30 days); LinkedIn has no title-only operator, so results can include postings that only mention the title.";
export const MATCH_METHOD_NOTE =
  "Keyword matching of the text against the catalog's signals and posted titles. It is not an assessment of the person, their skills or their chances of being hired.";
export const NOT_STORED_NOTE = "The text was not stored or logged.";

const FIELD_IDS = CAREER_FIELDS.map((field) => field.id);
const KIND_IDS = ["new", "reshaped", "growth"] as const;
const REACH_IDS = ["open", "stretch", "advanced"] as const;

/** "US job postings from the last 30 days whose title contains these words, from one job index, counted on Dec 10, 2026". */
export function sourceLine(checkedAt: string): string {
  return `US job postings from the last 30 days whose title contains these words, from one job index, counted on ${formatCheckedDate(checkedAt)}`;
}

function latest(dates: readonly string[]): string {
  return dates.reduce((max, date) => (date > max ? date : max), dates[0] ?? COUNTS_SNAPSHOT.checkedAt);
}

const pageUrl = (id: string) => roleUrl(id, MCP_SITE_URL);

type CountedTitle = { title: string; count: number; checkedAt: string };

function countedTitles(family: CareerRoleFamily): (CountedTitle & { isHeadline: boolean })[] {
  return postedCountViews(family).map((view) => ({ title: view.title, count: view.count, checkedAt: view.checkedAt, isHeadline: view.isHeadline }));
}

type FamilyRef = { id: string; title: string; url: string };
const familyRef = (family: CareerRoleFamily): FamilyRef => ({ id: family.id, title: familyTitle(family), url: pageUrl(family.id) });

/** Live family by id, retired id, or posted title. */
function lookupFamily(input: string): { family: CareerRoleFamily; via: "id" | "old-id" | "title"; matchedTitle?: string } | null {
  const resolved = resolveFamilyId(input);
  if (resolved && isOfferable(resolved.family)) return { family: resolved.family, via: resolved.retired ? "old-id" : "id" };
  const hit = findFamilyByTitle(input);
  if (hit && isOfferable(hit.family)) return { family: hit.family, via: "title", matchedTitle: hit.matched };
  return null;
}

/** Trim and collapse whitespace; control characters become spaces. */
function clean(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
}

// ---------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------

const str = (description: string, extra: Partial<JsonSchema> = {}): JsonSchema => ({ type: "string", description, ...extra });
const nullableStr = (description: string): JsonSchema => ({ type: ["string", "null"], description });
const int = (description: string, extra: Partial<JsonSchema> = {}): JsonSchema => ({ type: "integer", description, ...extra });
const arr = (items: JsonSchema, description?: string): JsonSchema => ({ type: "array", items, ...(description ? { description } : {}) });
const obj = (properties: Record<string, JsonSchema>, required: string[] = Object.keys(properties), description?: string): JsonSchema => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
  ...(description ? { description } : {}),
});

const countedTitleSchema = obj({
  title: str("A job title as employers post it."),
  count: int("US postings in the last 30 days whose title contains these words, in one job index.", { minimum: 0 }),
  checkedAt: str("Date the count was taken (YYYY-MM-DD)."),
});
const countedTitleWithHeadlineSchema = obj({
  ...countedTitleSchema.properties!,
  isHeadline: { type: "boolean", description: "True for the title the family leads with." },
});
const familyRefSchema = obj({ id: str("Family id."), title: str("Headline title."), url: str("Role page URL.") });
const searchSchema = obj({
  title: str("The title searched for."),
  linkedin: str("LinkedIn quoted keyword search, last 30 days."),
  indeed: str("Indeed title:(\"...\") search."),
  google: str("Google search for the quoted title plus 'jobs'."),
});
const sourceProps = {
  source: str("What every count is and when it was taken."),
  checkedAt: str("Latest check date among the counts in this result (YYYY-MM-DD)."),
};

// ---------------------------------------------------------------------------
// Tool definitions
// ---------------------------------------------------------------------------

export type ToolAnnotations = {
  title: string;
  readOnlyHint: true;
  destructiveHint: false;
  idempotentHint: true;
  openWorldHint: false;
};

export type ToolDefinition = {
  name: string;
  title: string;
  description: string;
  inputSchema: JsonSchema;
  outputSchema: JsonSchema;
  annotations: ToolAnnotations;
};

const annotations = (title: string): ToolAnnotations => ({
  title,
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
});

/**
 * One-line justifications for each annotation, kept for directory forms that
 * ask for them (OpenAI requires a justification per hint).
 */
export const ANNOTATION_JUSTIFICATIONS = {
  readOnlyHint: "Every tool only reads a fixed catalog and its posting counts; nothing is created, changed or sent.",
  destructiveHint: "No tool modifies or deletes anything.",
  idempotentHint: "The same arguments give the same result until that title's count is re-checked (each count carries the date it was checked).",
  openWorldHint: "Tools read only this site's own catalog; they do not call or search other services. Search links are built as text and not fetched.",
} as const;

const listInput = obj(
  {
    field: { type: "string", enum: FIELD_IDS, description: `Only families in this field. One of: ${FIELD_IDS.join(", ")}.` },
    kind: { type: "string", enum: KIND_IDS, description: "new = a title that barely existed five years ago; reshaped = a long-standing title whose tasks changed; growth = a long-standing title employers keep posting." },
    query: str("Case-insensitive text to find in any posted title of the family, for example 'analyst'.", { maxLength: QUERY_MAX }),
    limit: int(`Families per page (1-${LIST_MAX_LIMIT}, default ${LIST_DEFAULT_LIMIT}).`, { minimum: 1, maximum: LIST_MAX_LIMIT }),
    cursor: str("nextCursor from a previous call, to get the next page.", { maxLength: 20 }),
  },
  [],
);

const listOutput = obj({
  families: arr(
    obj({
      id: str("Family id; pass it to get_role_family."),
      title: str("The title the family leads with (the headline employers post)."),
      field: str("Field id."),
      fieldLabel: str("Field name."),
      kind: { type: "string", enum: KIND_IDS },
      reach: { type: "string", enum: REACH_IDS, description: "open = open to career changers; stretch = usually needs a prior job first; advanced = specialist." },
      postedTitleCount: int("How many posted titles (10+ postings each) the family has.", { minimum: 0 }),
      headlineCount: { ...countedTitleSchema, type: ["object", "null"] },
      url: str("Role page URL."),
    }),
  ),
  total: int("Families matching the filters.", { minimum: 0 }),
  nextCursor: nullableStr("Pass as cursor to get the next page; null on the last page."),
  ...sourceProps,
});

const getInput = obj({ id: str("A family id (from list_role_families), an older id, or a posted job title.", { minLength: 1, maxLength: TITLE_MAX }) });

const vocabularySchema = obj({
  then: str("How the task was written on an older résumé."),
  postedAs: str("What postings call the task now."),
  expectedTools: arr(str("A product or skill postings name.")),
  whatChanged: str("What software now does and what the person still does."),
});

const getOutput = obj({
  id: str("Family id."),
  url: str("Role page URL; cite it."),
  title: str("The title the family leads with."),
  resolvedFrom: obj(
    {
      input: str("What was asked for."),
      via: { type: "string", enum: ["id", "old-id", "title"] },
      matchedTitle: nullableStr("The catalog title that matched, when found by title."),
    },
    ["input", "via", "matchedTitle"],
  ),
  field: str("Field id."),
  fieldLabel: str("Field name."),
  kind: { type: "string", enum: KIND_IDS },
  kindLabel: str("Kind in words."),
  reach: { type: "string", enum: REACH_IDS },
  reachLabel: str("Reach in words."),
  barrier: nullableStr("For stretch and advanced families: what usually comes first."),
  baseFamily: { ...familyRefSchema, type: ["object", "null"], description: "The job usually held first, for specialised titles." },
  thin: { type: "boolean", description: "True when the headline has 25-99 postings: a real but small title." },
  blurb: nullableStr("What the work is, as postings describe it."),
  postedTitles: arr(countedTitleWithHeadlineSchema, "Headline first, then other posted titles with 10+ postings, by count."),
  coreCapabilities: arr(str("A capability postings ask for.")),
  typicalGaps: arr(str("Something to learn first.")),
  taskVocabulary: arr(vocabularySchema, "Then -> posted as -> expected tools -> what changed."),
  sourceBackgrounds: arr(str("A title the catalog lists as a background for this family (editorial, not measured from postings).")),
  honestObstacleNote: nullableStr("What makes the move hard."),
  relatedFamilies: arr(familyRefSchema),
  headlineSearch: searchSchema,
  indeedAnyTitleQuery: nullableStr("One Indeed query that matches any of the posted titles."),
  linkedinNote: str("How the LinkedIn links search."),
  ...sourceProps,
});

const translateInput = obj({ title: str("Any job title, old or current, for example 'Bookkeeper' or 'Go-to-Market Engineer'.", { minLength: 1, maxLength: TITLE_MAX }) });

const translateOutput = obj({
  input: str("The title as received (trimmed)."),
  match: {
    type: "string",
    enum: ["posted-title", "old-name", "closest", "none"],
    description:
      "posted-title = the title (or the same title without level words such as Senior) is in the catalog; old-name = an older title this site used, now shown under a posted title; closest = no match, keyword candidates only; none = nothing matched.",
  },
  matchedTitle: nullableStr("The catalog or older title that matched."),
  family: { ...familyRefSchema, type: ["object", "null"], description: "The matching family (null for closest and none)." },
  postedTitle: nullableStr("The title employers post for this job: the family's headline."),
  alsoPostedAs: arr(countedTitleSchema, "Other titles the same job is posted under, with counts."),
  inputTitle: obj({
    counted: { type: "boolean", description: "True when the typed title itself has a count with 10+ postings." },
    count: { type: ["integer", "null"], description: "Its count when counted." },
    checkedAt: nullableStr("Its check date when counted."),
  }),
  closest: arr(
    obj({ ...familyRefSchema.properties!, score: { type: "number" }, matchedSignals: arr(str("A catalog term found in the title.")) }),
    "Only for match = closest: keyword candidates, not equivalents.",
  ),
  note: str("One plain sentence on what the result means."),
  ...sourceProps,
});

const matchInput = obj(
  {
    background: str("Free text describing past work (job titles, tasks, tools). Not stored.", { minLength: 1, maxLength: BACKGROUND_MAX }),
    limit: int(`Candidates to return (1-${MATCH_MAX_LIMIT}, default ${MATCH_DEFAULT_LIMIT}).`, { minimum: 1, maximum: MATCH_MAX_LIMIT }),
  },
  ["background"],
);

const matchOutput = obj({
  candidates: arr(
    obj({
      rank: int("1 = most keyword overlap.", { minimum: 1 }),
      id: str("Family id."),
      title: str("Headline title."),
      url: str("Role page URL."),
      field: str("Field id."),
      kind: { type: "string", enum: KIND_IDS },
      reach: { type: "string", enum: REACH_IDS },
      barrier: nullableStr("For stretch and advanced families: what usually comes first."),
      score: { type: "number", description: "Keyword score; only meaningful for ordering within this result." },
      matchedSignals: arr(str("A catalog term found in the text.")),
      headlineCount: { ...countedTitleSchema, type: ["object", "null"] },
    }),
  ),
  method: str("How candidates were chosen."),
  stored: { type: "boolean", enum: [false], description: "Always false: the text is not stored." },
  note: str("Plain statement about storage and meaning."),
  ...sourceProps,
});

const linksInput = obj(
  {
    title: str("A posted title from the catalog, or a family id.", { minLength: 1, maxLength: TITLE_MAX }),
    location: str("Optional place, for example 'Austin, TX' or 'Remote'.", { maxLength: LOCATION_MAX }),
  },
  ["title"],
);

const linksOutput = obj({
  family: familyRefSchema,
  title: str("The posted title the links search for."),
  location: nullableStr("The place added to each search, if any."),
  searches: arr(searchSchema, "The requested title first, then up to two other posted titles of the family."),
  indeedAnyTitleQuery: nullableStr("One Indeed query that matches any of the searched titles."),
  linkedinNote: str("How the LinkedIn links search."),
  ...sourceProps,
});

export const MCP_TOOLS: readonly ToolDefinition[] = [
  {
    name: "list_role_families",
    title: "List role families",
    description:
      "List job families from a catalog of titles US employers post. Each family has a headline title, its field, kind (new, reshaped or growth), reach, " +
      "how many posted titles it has, the headline's dated posting count and its page URL. Use it to browse or to find a family id; filter by field, kind or a word in the title. " +
      "Counts are US postings in the last 30 days whose title contains the words, from one job index, not the number of open jobs.",
    inputSchema: listInput,
    outputSchema: listOutput,
    annotations: annotations("List role families"),
  },
  {
    name: "get_role_family",
    title: "Get one role family",
    description:
      "Everything public about one job family: every title it is posted under with dated counts, what the work is, core capabilities, typical gaps, " +
      "how older résumé tasks are described in postings now (then, posted as, expected tools, what changed), related families, listed backgrounds, " +
      "the barrier for stretch roles, job search links and the page URL. Accepts a family id, an older id, or a posted title.",
    inputSchema: getInput,
    outputSchema: getOutput,
    annotations: annotations("Get one role family"),
  },
  {
    name: "translate_job_title",
    title: "Translate a job title",
    description:
      "Given any job title, say what employers post that job as now. Exact posted titles match first, then older titles this site used, then keyword " +
      "candidates marked 'closest' (not equivalents). Returns the posted title, the other titles with dated counts, and whether the typed title itself is counted. " +
      "Returns match 'none' rather than guessing when the evidence is weak.",
    inputSchema: translateInput,
    outputSchema: translateOutput,
    annotations: annotations("Translate a job title"),
  },
  {
    name: "match_background",
    title: "Match a work background to role families",
    description:
      "Rank role families whose catalog keywords appear in a free-text description of past work, with the matched terms, reach and barrier for each. " +
      "This is keyword matching against the catalog, not an assessment of the person. The text is not stored or logged.",
    inputSchema: matchInput,
    outputSchema: matchOutput,
    annotations: annotations("Match a background to role families"),
  },
  {
    name: "build_job_search_links",
    title: "Build job search links",
    description:
      "Build LinkedIn, Indeed and Google job searches for a posted title from the catalog (or a family id), optionally in one place, plus the same for up to two " +
      "other titles of that family. Links are built in code from exact titles. LinkedIn links are quoted keyword searches, not title-only searches. " +
      "Rejects titles that are not in the catalog; use translate_job_title first.",
    inputSchema: linksInput,
    outputSchema: linksOutput,
    annotations: annotations("Build job search links"),
  },
];

export const MCP_TOOL_NAMES = MCP_TOOLS.map((tool) => tool.name);

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------

export type ToolCallResult = {
  content: { type: "text"; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
};

export class ToolNotFoundError extends Error {}

function ok(summary: string, structured: Record<string, unknown>): ToolCallResult {
  return {
    content: [
      { type: "text", text: summary },
      { type: "text", text: JSON.stringify(structured) },
    ],
    structuredContent: structured,
  };
}

function toolError(message: string): ToolCallResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

// ---------------------------------------------------------------------------
// Implementations
// ---------------------------------------------------------------------------

function listRoleFamilies(args: Record<string, unknown>): ToolCallResult {
  const field = args.field as string | undefined;
  const kind = args.kind as string | undefined;
  const query = typeof args.query === "string" ? clean(args.query).toLowerCase() : "";
  const limit = (args.limit as number | undefined) ?? LIST_DEFAULT_LIMIT;
  let offset = 0;
  if (args.cursor !== undefined) {
    const parsed = /^\d{1,6}$/.test(args.cursor as string) ? Number(args.cursor) : NaN;
    if (!Number.isFinite(parsed)) return toolError("cursor is not valid. Pass the nextCursor value from the previous result, or leave it out to start at the beginning.");
    offset = parsed;
  }

  const matching = liveFamilies()
    .filter((family) => !field || family.field === field)
    .filter((family) => !kind || family.kind === kind)
    .map((family) => ({ family, titles: countedTitles(family) }))
    .filter(({ family, titles }) => !query || [familyTitle(family), ...titles.map((t) => t.title)].some((title) => title.toLowerCase().includes(query)));

  const page = matching.slice(offset, offset + limit);
  const families = page.map(({ family, titles }) => {
    const head = titles.find((title) => title.isHeadline) ?? null;
    return {
      id: family.id,
      title: familyTitle(family),
      field: family.field,
      fieldLabel: fieldLabel(family.field),
      kind: family.kind,
      reach: family.reach,
      postedTitleCount: titles.length,
      headlineCount: head ? { title: head.title, count: head.count, checkedAt: head.checkedAt } : null,
      url: pageUrl(family.id),
    };
  });
  const nextOffset = offset + page.length;
  const checkedAt = latest(families.flatMap((family) => (family.headlineCount ? [family.headlineCount.checkedAt] : [])));
  const structured = {
    families,
    total: matching.length,
    nextCursor: nextOffset < matching.length ? String(nextOffset) : null,
    source: sourceLine(checkedAt),
    checkedAt,
  };
  const lines = families.map(
    (family) =>
      `- ${family.title} (${family.id}; ${family.kind}, ${family.reach})${family.headlineCount ? `: about ${family.headlineCount.count.toLocaleString("en-US")} postings, checked ${family.headlineCount.checkedAt}` : ""}. ${family.url}`,
  );
  const summary = families.length
    ? `${matching.length} role families match; showing ${offset + 1}-${nextOffset}.\n${lines.join("\n")}\nCounts: ${structured.source}.`
    : `No role families match these filters (${matching.length} in total).`;
  return ok(summary, structured);
}

function getRoleFamily(args: Record<string, unknown>): ToolCallResult {
  const input = clean(args.id as string);
  if (!input) return toolError("id is empty. Pass a family id from list_role_families, an older id, or a posted job title.");
  const found = lookupFamily(input);
  if (!found) return toolError(`No role family matches "${input}". Use list_role_families to see ids, or translate_job_title for a title that is not in the catalog.`);
  const { family } = found;
  const view = buildRolePageView(family);
  const titles = countedTitles(family);
  const searches = buildTitleSearches([view.title]);
  const checkedAt = latest(titles.map((title) => title.checkedAt));
  const structured = {
    id: family.id,
    url: pageUrl(family.id),
    title: view.title,
    resolvedFrom: { input, via: found.via, matchedTitle: found.matchedTitle ?? null },
    field: family.field,
    fieldLabel: view.fieldLabel,
    kind: family.kind,
    kindLabel: view.kindLabel,
    reach: family.reach,
    reachLabel: view.reachLabel,
    barrier: view.barrier,
    baseFamily: view.baseFamily ? { id: view.baseFamily.id, title: view.baseFamily.title, url: pageUrl(view.baseFamily.id) } : null,
    thin: isThin(family),
    blurb: view.blurb,
    postedTitles: titles,
    coreCapabilities: family.coreCapabilities.filter((item) => item.trim()),
    typicalGaps: view.typicalGaps,
    taskVocabulary: view.taskVocabulary.map((row) => ({ then: row.then, postedAs: row.postedAs, expectedTools: [...row.expectedTools], whatChanged: row.whatChanged })),
    sourceBackgrounds: view.sourceBackgrounds,
    honestObstacleNote: view.honestObstacleNote,
    relatedFamilies: view.related.map((link) => ({ id: link.id, title: link.title, url: pageUrl(link.id) })),
    headlineSearch: { title: searches[0]!.title, ...searches[0]!.links },
    indeedAnyTitleQuery: titles.length > 1 ? buildIndeedAnyTitleQuery(titles.map((title) => title.title)) : null,
    linkedinNote: LINKEDIN_NOTE,
    source: sourceLine(checkedAt),
    checkedAt,
  };
  const head = titles.find((title) => title.isHeadline);
  const others = titles.filter((title) => !title.isHeadline);
  const summary = [
    `${view.title} (${family.id}): ${view.kindLabel.toLowerCase()}, ${view.reachLabel.toLowerCase()}.`,
    view.blurb ?? "",
    head ? `About ${head.count.toLocaleString("en-US")} US postings used this title in the last 30 days (checked ${head.checkedAt}).` : "",
    others.length ? `Also posted as: ${others.map((title) => `${title.title} (${title.count.toLocaleString("en-US")})`).join(", ")}.` : "",
    view.barrier ? `Barrier: ${view.barrier}` : "",
    `Page: ${structured.url}`,
    `Counts: ${structured.source}.`,
  ]
    .filter(Boolean)
    .join("\n");
  return ok(summary, structured);
}

/** Older display titles this site used, keyed by normalised title, with the live family each now resolves to. */
const OLD_TITLE_INDEX = (() => {
  const index = new Map<string, { title: string; family: CareerRoleFamily }>();
  for (const entry of LEGACY_CAREER_MAP_TITLES) {
    const resolved = resolveFamilyId(entry.id);
    if (!resolved || !resolved.retired || !isOfferable(resolved.family)) continue;
    const key = normalizeTitle(entry.title);
    if (key && !index.has(key)) index.set(key, { title: entry.title, family: resolved.family });
  }
  return index;
})();

function translateJobTitle(args: Record<string, unknown>): ToolCallResult {
  const input = clean(args.title as string);
  if (!input || !normalizeTitle(input)) return toolError("title is empty. Pass a job title such as 'Bookkeeper'.");

  const own = getTitleCount(input);
  const inputTitle =
    own && own.count >= 10 ? { counted: true, count: own.count, checkedAt: own.checkedAt } : { counted: false, count: null, checkedAt: null };

  const describe = (family: CareerRoleFamily) => {
    const titles = countedTitles(family);
    const postedTitle = familyTitle(family);
    return { titles, postedTitle, also: titles.filter((title) => title.title !== postedTitle).map(({ title, count, checkedAt }) => ({ title, count, checkedAt })) };
  };

  const hit = findFamilyByTitle(input);
  if (hit && isOfferable(hit.family)) {
    const { titles, postedTitle, also } = describe(hit.family);
    const checkedAt = latest(titles.map((title) => title.checkedAt));
    const same = normalizeTitle(hit.matched) === normalizeTitle(postedTitle);
    const note = same
      ? `"${postedTitle}" is still the title employers post for this job.`
      : `"${hit.matched}" is one of the titles this job is posted under; the family leads with "${postedTitle}".`;
    const structured = {
      input,
      match: "posted-title",
      matchedTitle: hit.matched,
      family: familyRef(hit.family),
      postedTitle,
      alsoPostedAs: also,
      inputTitle,
      closest: [],
      note,
      source: sourceLine(checkedAt),
      checkedAt,
    };
    return ok(translateSummary(structured), structured);
  }

  const old = OLD_TITLE_INDEX.get(normalizeTitle(input));
  if (old) {
    const { titles, postedTitle, also } = describe(old.family);
    const checkedAt = latest(titles.map((title) => title.checkedAt));
    const structured = {
      input,
      match: "old-name",
      matchedTitle: old.title,
      family: familyRef(old.family),
      postedTitle,
      alsoPostedAs: also,
      inputTitle,
      closest: [],
      note: `"${old.title}" is an older title this site used; the job is shown as "${postedTitle}", the title employers post.`,
      source: sourceLine(checkedAt),
      checkedAt,
    };
    return ok(translateSummary(structured), structured);
  }

  const candidates = scoreFamilies(input, { limit: 3 }).filter((entry) => entry.score >= CLOSEST_MIN_SCORE);
  const closest = candidates.map(({ family, score, matched }) => ({ ...familyRef(family), score, matchedSignals: matched }));
  const checkedAt = latest(candidates.flatMap(({ family }) => countedTitles(family).slice(0, 1).map((title) => title.checkedAt)));
  const structured = {
    input,
    match: closest.length ? "closest" : "none",
    matchedTitle: null,
    family: null,
    postedTitle: null,
    alsoPostedAs: [],
    inputTitle,
    closest,
    note: closest.length
      ? `"${input}" is not a title in the catalog. These families share words with it; they are candidates to check, not the same job.`
      : `"${input}" is not a title in the catalog and no family shares enough words with it to suggest one.`,
    source: sourceLine(checkedAt),
    checkedAt,
  };
  return ok(translateSummary(structured), structured);
}

function translateSummary(result: {
  note: string;
  family: FamilyRef | null;
  postedTitle: string | null;
  alsoPostedAs: CountedTitle[];
  inputTitle: { counted: boolean; count: number | null; checkedAt: string | null };
  closest: FamilyRef[];
  source: string;
  input: string;
}): string {
  const lines = [result.note];
  if (result.family) {
    if (result.alsoPostedAs.length) lines.push(`Also posted as: ${result.alsoPostedAs.map((title) => `${title.title} (${title.count.toLocaleString("en-US")})`).join(", ")}.`);
    lines.push(`Page: ${result.family.url}`);
  }
  for (const candidate of result.closest) lines.push(`- closest: ${candidate.title} (${candidate.id}) ${candidate.url}`);
  if (result.inputTitle.counted) lines.push(`"${result.input}" itself: about ${result.inputTitle.count!.toLocaleString("en-US")} postings (checked ${result.inputTitle.checkedAt}).`);
  if (result.family || result.closest.length) lines.push(`Counts: ${result.source}.`);
  return lines.join("\n");
}

function matchBackground(args: Record<string, unknown>): ToolCallResult {
  const background = args.background as string;
  if (!background.trim()) return toolError("background is empty. Describe past work in a few sentences: titles, tasks and tools.");
  const limit = (args.limit as number | undefined) ?? MATCH_DEFAULT_LIMIT;
  const scored = scoreFamilies(background, { limit });
  const candidates = scored.map(({ family, score, matched }, index) => {
    const head = countedTitles(family).find((title) => title.isHeadline) ?? null;
    return {
      rank: index + 1,
      id: family.id,
      title: familyTitle(family),
      url: pageUrl(family.id),
      field: family.field,
      kind: family.kind,
      reach: family.reach,
      barrier: family.reach !== "open" && family.barrier?.trim() ? family.barrier.trim() : null,
      score,
      matchedSignals: matched,
      headlineCount: head ? { title: head.title, count: head.count, checkedAt: head.checkedAt } : null,
    };
  });
  const checkedAt = latest(candidates.flatMap((candidate) => (candidate.headlineCount ? [candidate.headlineCount.checkedAt] : [])));
  const structured = {
    candidates,
    method: MATCH_METHOD_NOTE,
    stored: false,
    note: candidates.length ? `${NOT_STORED_NOTE} Candidates are families to read about, not a verdict.` : `${NOT_STORED_NOTE} No catalog keywords were found in the text.`,
    source: sourceLine(checkedAt),
    checkedAt,
  };
  const lines = candidates.map(
    (candidate) => `${candidate.rank}. ${candidate.title} (${candidate.id}; ${REACH_LABELS[candidate.reach].toLowerCase()}) matched: ${candidate.matchedSignals.join(", ")}. ${candidate.url}`,
  );
  const summary = [MATCH_METHOD_NOTE, ...(lines.length ? lines : ["No catalog keywords were found in the text."]), structured.note].join("\n");
  return ok(summary, structured);
}

function buildJobSearchLinksTool(args: Record<string, unknown>): ToolCallResult {
  const input = clean(args.title as string);
  if (!input) return toolError("title is empty. Pass a posted title from the catalog or a family id.");
  const location = typeof args.location === "string" ? clean(args.location) : "";

  let family: CareerRoleFamily | null = null;
  let title: string | null = null;
  const resolved = resolveFamilyId(input);
  if (resolved && isOfferable(resolved.family)) {
    family = resolved.family;
    title = familyTitle(family);
  } else {
    const hit = findFamilyByTitle(input);
    if (hit && isOfferable(hit.family) && countedTitles(hit.family).some((entry) => entry.title === hit.matched)) {
      family = hit.family;
      title = hit.matched;
    }
  }
  if (!family || !title) {
    return toolError(
      `"${input}" is not a posted title in the catalog. Links are only built for titles employers post (10+ postings). Call translate_job_title to find the posted title first.`,
    );
  }
  const titles = countedTitles(family);
  const others = titles.filter((entry) => entry.title !== title).slice(0, 2).map((entry) => entry.title);
  const searched = [title, ...others];
  const searches = buildTitleSearches(searched, location).map((entry) => ({ title: entry.title, ...entry.links }));
  const checkedAt = latest(titles.filter((entry) => searched.includes(entry.title)).map((entry) => entry.checkedAt));
  const structured = {
    family: familyRef(family),
    title,
    location: location || null,
    searches,
    indeedAnyTitleQuery: searched.length > 1 ? buildIndeedAnyTitleQuery(searched) : null,
    linkedinNote: LINKEDIN_NOTE,
    source: sourceLine(checkedAt),
    checkedAt,
  };
  const summary = [
    `Job searches for "${title}"${location ? ` near ${location}` : ""} and ${others.length} other posted title${others.length === 1 ? "" : "s"} of ${structured.family.title}:`,
    ...searches.map((entry) => `- ${entry.title}: LinkedIn ${entry.linkedin} | Indeed ${entry.indeed} | Google ${entry.google}`),
    LINKEDIN_NOTE,
    `Page: ${structured.family.url}`,
  ].join("\n");
  return ok(summary, structured);
}

const IMPLEMENTATIONS: Record<string, (args: Record<string, unknown>) => ToolCallResult> = {
  list_role_families: listRoleFamilies,
  get_role_family: getRoleFamily,
  translate_job_title: translateJobTitle,
  match_background: matchBackground,
  build_job_search_links: buildJobSearchLinksTool,
};

export function getToolDefinition(name: string): ToolDefinition | null {
  return MCP_TOOLS.find((tool) => tool.name === name) ?? null;
}

/**
 * Run a tool. Unknown tool names throw ToolNotFoundError (a protocol error);
 * bad arguments come back as `isError: true` results with a plain message.
 */
export function callTool(name: string, rawArgs: unknown): ToolCallResult {
  const tool = getToolDefinition(name);
  const implementation = IMPLEMENTATIONS[name];
  if (!tool || !implementation) throw new ToolNotFoundError(`Unknown tool: ${name}`);
  const args = rawArgs === undefined || rawArgs === null ? {} : rawArgs;
  const problems = validateJson(tool.inputSchema, args, "arguments");
  if (problems.length) return toolError(`Invalid arguments for ${name}: ${problems.join("; ")}.`);
  return implementation(args as Record<string, unknown>);
}

