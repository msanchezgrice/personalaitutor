/**
 * De-duplicates the "Tools I use" list on a public profile.
 *
 * Learners type their tools freely, and the onboarding and Career Map steps
 * add their own, so a stored list often reads like "OpenAI API, Zapier,
 * OpenAI, LLMs". This keeps one entry per tool, in the person's order:
 *
 * - case-insensitive and whitespace-insensitive matches collapse;
 * - an entry that is another entry plus a generic suffix ("API", "SDK",
 *   "platform", ...) collapses into the more specific one, kept at the
 *   position of the first of the two;
 * - a category word that is not a tool ("LLMs", "spreadsheets", ...) is
 *   dropped when a named tool of that category is also listed.
 *
 * Pure: no I/O, safe on the server and in the browser. Applied where the
 * profile is rendered, so stored profiles are fixed without a migration.
 */

const GENERIC_SUFFIXES = ["api", "apis", "sdk", "sdks", "platform", "cli", "app"] as const;

type ToolCategory = { words: readonly string[]; tools: readonly RegExp[] };

/** Category words, and the named tools that make each one redundant. */
const TOOL_CATEGORIES: readonly ToolCategory[] = [
  {
    words: [
      "llm",
      "llms",
      "large language model",
      "large language models",
      "ai models",
      "ai model",
      "generative ai",
      "genai",
      "gen ai",
      "ai chatbots",
      "chatbots",
      "ai assistants",
      "ai tools",
    ],
    tools: [
      /^openai\b/,
      /^chat ?gpt\b/,
      /^gpt[- ]?\d/,
      /^claude\b/,
      /^anthropic\b/,
      /^gemini\b/,
      /^google gemini\b/,
      /^llama\b/,
      /^mistral\b/,
      /^(microsoft |github )?copilot\b/,
      /^perplexity\b/,
      /^deepseek\b/,
      /^grok\b/,
    ],
  },
  {
    words: ["spreadsheets", "spreadsheet"],
    tools: [/^(microsoft )?excel\b/, /^google sheets\b/, /^airtable\b/, /^smartsheet\b/],
  },
  {
    words: ["automation", "automation tools", "no-code", "no code", "no-code tools", "no code tools", "workflow automation"],
    tools: [/^zapier\b/, /^make(\.com)?$/, /^n8n\b/, /^(microsoft )?power automate\b/, /^bubble\b/],
  },
  {
    words: ["crm", "crms"],
    tools: [/^salesforce\b/, /^hubspot\b/, /^pipedrive\b/, /^zoho crm\b/],
  },
  {
    words: ["design tools"],
    tools: [/^figma\b/, /^canva\b/, /^sketch\b/, /^adobe (photoshop|illustrator|xd)\b/],
  },
];

function normalize(value: string): string {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

/** "openai api" -> "openai"; "stripe sdk" -> "stripe". Never strips the whole name. */
function baseName(key: string): string {
  let base = key;
  for (;;) {
    const words = base.split(" ");
    if (words.length < 2) return base;
    const last = words[words.length - 1] as (typeof GENERIC_SUFFIXES)[number];
    if (!GENERIC_SUFFIXES.includes(last)) return base;
    base = words.slice(0, -1).join(" ");
  }
}

function categoryOf(key: string): ToolCategory | null {
  return TOOL_CATEGORIES.find((category) => category.words.includes(key)) ?? null;
}

/**
 * De-duplicates tool names, keeping the person's order. `max` caps the
 * result after de-duplication (no cap when omitted).
 */
export function dedupeToolNames(tools: ReadonlyArray<string>, options: { max?: number } = {}): string[] {
  // One slot per base name; a later, more specific entry replaces the text in place.
  const slots: Array<{ base: string; key: string; value: string }> = [];
  for (const raw of tools) {
    const value = raw.replace(/\s+/g, " ").trim();
    if (!value) continue;
    const key = normalize(value);
    const base = baseName(key);
    const existing = slots.find((slot) => slot.base === base);
    if (!existing) {
      slots.push({ base, key, value });
      continue;
    }
    // Keep the more specific spelling ("OpenAI API" over "OpenAI").
    if (key.length > existing.key.length) {
      existing.key = key;
      existing.value = value;
    }
  }

  const bases = slots.map((slot) => slot.base);
  const kept = slots.filter((slot) => {
    const category = categoryOf(slot.key) ?? categoryOf(slot.base);
    if (!category) return true;
    const hasNamedTool = bases.some((base) => base !== slot.base && category.tools.some((pattern) => pattern.test(base)));
    return !hasNamedTool;
  });

  const values = kept.map((slot) => slot.value);
  return typeof options.max === "number" && options.max >= 0 ? values.slice(0, options.max) : values;
}
